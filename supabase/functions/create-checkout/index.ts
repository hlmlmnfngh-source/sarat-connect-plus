import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { lahzaReference, lahzaRequest, toMinorUnits } from "../_shared/lahza.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type Body = {
  // What we're paying for
  kind: "service" | "package" | "project" | "milestone";
  // For services / packages
  service_id?: string;
  package_type?: "basic" | "standard" | "premium";
  // For project / milestone payments
  project_id?: string;
  // Required for project / milestone payments: the accepted proposal the
  // price is derived from (server-side).
  proposal_id?: string;
  // For project payments, the seller is the freelancer chosen
  seller_id?: string;

  title?: string;
  description?: string;
  requirements?: string;
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY") ?? "";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Not authenticated");

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userRes, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userRes.user?.email) throw new Error("Not authenticated");
    const user = userRes.user;

    const admin = createClient(supabaseUrl, serviceKey);

    // Which provider takes new payments: payment_settings.provider.
    const { data: providerData, error: providerErr } = await admin.rpc("current_payment_provider");
    if (providerErr) throw new Error("Could not resolve the payment provider");
    const provider: "stripe" | "lahza" = providerData === "lahza" ? "lahza" : "stripe";
    if (provider === "stripe" && !stripeKey) throw new Error("Stripe is not configured");

    const body: Body = await req.json();

    // Resolve seller, price, title
    let sellerId = body.seller_id ?? null;
    // Never trust a client-supplied amount: every branch below derives the
    // price server-side from services / service_packages / proposals.
    let amountUsd = 0;

    let title = body.title ?? "Sarat order";
    let description = body.description ?? "";
    let serviceId: string | null = body.service_id ?? null;
    let projectId: string | null = body.project_id ?? null;
    let packageType: Body["package_type"] | null = body.package_type ?? null;
    let proposalId: string | null = null;

    if (body.kind === "service" || body.kind === "package") {
      if (!serviceId) throw new Error("service_id is required");
      const { data: svc, error } = await admin
        .from("services")
        .select("id,seller_id,title,price")
        .eq("id", serviceId)
        .maybeSingle();
      if (error || !svc) throw new Error("Service not found");
      sellerId = svc.seller_id;
      title = svc.title;

      if (body.kind === "package") {
        if (!packageType) throw new Error("package_type is required");
        const { data: pkg, error: pErr } = await admin
          .from("service_packages")
          .select("price,title")
          .eq("service_id", serviceId)
          .eq("package_type", packageType)
          .maybeSingle();
        if (pErr || !pkg) throw new Error("Package not found");
        amountUsd = Number(pkg.price);
        title = `${svc.title} — ${pkg.title}`;
      } else {
        amountUsd = Number(svc.price);
      }
    } else if (body.kind === "project" || body.kind === "milestone") {
      if (!projectId) throw new Error("project_id is required");
      if (!body.proposal_id) throw new Error("proposal_id is required for project payments");
      const { data: proj, error } = await admin
        .from("projects")
        .select("id,buyer_id,title,status")
        .eq("id", projectId)
        .maybeSingle();
      if (error || !proj) throw new Error("Project not found");
      if (proj.buyer_id !== user.id) throw new Error("Only the project owner can pay");
      if (body.kind === "project" && proj.status !== "open") {
        throw new Error("This project is no longer open for hiring");
      }

      // The amount MUST come from the chosen proposal on this project — never
      // from the request body — otherwise a buyer could pay any amount.
      // The proposal stays pending until the payment is confirmed: the
      // stripe-webhook function then accepts it and rejects the others, so a
      // cancelled checkout leaves every offer open. "accepted" is still
      // allowed for proposals accepted before that change; milestones are
      // only ever paid on the already accepted proposal.
      const { data: proposal, error: propErr } = await admin
        .from("proposals")
        .select("id,project_id,freelancer_id,price,status")
        .eq("id", body.proposal_id)
        .eq("project_id", projectId)
        .in("status", body.kind === "project" ? ["pending", "accepted"] : ["accepted"])
        .maybeSingle();
      if (propErr || !proposal) throw new Error("Proposal not found or no longer available for this project");
      proposalId = proposal.id;

      if (sellerId && sellerId !== proposal.freelancer_id) {
        throw new Error("seller_id does not match the proposal's freelancer");
      }
      sellerId = proposal.freelancer_id;
      amountUsd = Number(proposal.price);
      title = body.kind === "milestone"
        ? `${proj.title} — Milestone`
        : proj.title;
    }


    if (!sellerId) throw new Error("Seller could not be resolved");
    if (!amountUsd || amountUsd <= 0) throw new Error("Invalid amount");
    if (sellerId === user.id) throw new Error("You cannot pay yourself");

    const notReadyMessage =
      "This seller hasn't finished setting up their payout account yet, so they can't accept payments. Please try again later or contact the seller.";

    // Stripe Connect: the seller must have an onboarded Express account that
    // can accept charges, otherwise the destination charge would fail.
    // Lahza: the platform collects the payment and pays the seller later, so
    // the seller only needs payout details on file.
    const { data: sellerProfile } = await admin
      .from("profiles")
      .select("stripe_account_id,stripe_charges_enabled")
      .eq("id", sellerId)
      .maybeSingle();

    if (provider === "stripe") {
      if (!sellerProfile?.stripe_account_id || !sellerProfile.stripe_charges_enabled) {
        throw new Error(notReadyMessage);
      }
    } else {
      const { data: ready, error: readyErr } = await admin.rpc("seller_payment_ready", {
        p_seller_id: sellerId,
      });
      if (readyErr) throw new Error("Could not check the seller's payout details");
      if (!ready) throw new Error(notReadyMessage);
    }

    const origin = req.headers.get("origin");
    if (!origin) throw new Error("Missing checkout origin");

    // Commission comes from the seller's plan (free 20%, pro 15%, business
    // 10%). It is stored on the order so the Stripe application fee, the
    // wallet accounting and any later refund all use the same rate, even if
    // the seller changes plan before the order completes.
    const { data: rateData, error: rateErr } = await admin.rpc(
      "get_seller_commission_rate",
      { p_seller_id: sellerId },
    );
    if (rateErr) throw new Error("Could not resolve the seller's commission rate");
    const commissionRate = Number(rateData);
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 1) {
      throw new Error("Invalid commission rate");
    }

    // Create pending order
    const { data: order, error: orderErr } = await admin
      .from("orders")
      .insert({
        buyer_id: user.id,
        seller_id: sellerId,
        service_id: serviceId,
        project_id: projectId,
        package_type: packageType,
        price: amountUsd,
        commission_rate: commissionRate,
        status: "pending",
        requirements: body.requirements ?? null,
        payment_provider: provider,
        proposal_id: proposalId,
      })
      .select("id")
      .single();
    if (orderErr || !order) throw new Error(orderErr?.message ?? "Failed to create order");

    const cancelPendingOrder = async () => {
      const { error: cancelError } = await admin
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order.id)
        .eq("status", "pending");
      if (cancelError) {
        console.error("Failed to cancel order after checkout creation failed:", cancelError);
      }
    };

    if (provider === "lahza") {
      // Lahza hosted checkout. The payment is confirmed server-side by the
      // lahza-verify function when the buyer comes back to /payment/lahza;
      // the amount is checked against the order there, never trusted here.
      const reference = lahzaReference(order.id);
      let lahza: { authorization_url?: string; reference?: string };
      try {
        lahza = await lahzaRequest("/transaction/initialize", {
          method: "POST",
          body: {
            amount: String(toMinorUnits(amountUsd)),
            currency: "USD",
            email: user.email,
            reference,
            callback_url: `${origin}/payment/lahza?order_id=${order.id}`,
            metadata: JSON.stringify({
              order_id: order.id,
              buyer_id: user.id,
              seller_id: sellerId,
              kind: body.kind,
              ...(proposalId ? { proposal_id: proposalId } : {}),
            }),
          },
        });
        if (!lahza?.authorization_url) throw new Error("Lahza returned no checkout URL");
      } catch (lahzaError) {
        await cancelPendingOrder();
        throw lahzaError;
      }

      const { error: refError } = await admin
        .from("orders")
        .update({ lahza_reference: lahza.reference ?? reference })
        .eq("id", order.id);
      if (refError) {
        await cancelPendingOrder();
        throw new Error("Could not save the payment reference");
      }

      return new Response(
        JSON.stringify({ url: lahza.authorization_url, order_id: order.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    const customerId = customers.data[0]?.id;

    const totalCents = Math.round(amountUsd * 100);
    // Must equal price - ROUND(price * (1 - rate), 2) as computed by
    // record_seller_pending_payment, so Stripe's split matches the wallet.
    const sellerNetCents = Math.round(totalCents * (1 - commissionRate));
    const applicationFeeCents = totalCents - sellerNetCents;

    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Charge in USD only. With Adaptive Pricing the buyer can pay in a local
      // currency, and record_seller_pending_payment (USD-only, exact amount
      // match) would reject the paid order, leaving it stuck in pending.
      adaptive_pricing: { enabled: false },
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: totalCents,
            product_data: { name: title, description: description || undefined },
          },
          quantity: 1,
        },
      ],
      // Destination charge: the platform is the merchant of record, Stripe
      // moves the seller's net share to their connected account and the
      // application fee (the order's commission) stays on the platform.
      payment_intent_data: {
        application_fee_amount: applicationFeeCents,
        transfer_data: { destination: sellerProfile!.stripe_account_id },
        metadata: { order_id: order.id, seller_id: sellerId, buyer_id: user.id },
      },
      metadata: {
        order_id: order.id,
        buyer_id: user.id,
        seller_id: sellerId,
        kind: body.kind,
        ...(proposalId ? { proposal_id: proposalId } : {}),
      },
      success_url: `${origin}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/payment/cancelled?order_id=${order.id}`,
      });
    } catch (stripeError) {
      await cancelPendingOrder();
      throw stripeError;
    }

    await admin
      .from("orders")
      .update({ stripe_session_id: session.id })
      .eq("id", order.id);

    return new Response(
      JSON.stringify({ url: session.url, session_id: session.id, order_id: order.id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});