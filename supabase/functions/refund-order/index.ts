import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { lahzaRequest, toMinorUnits } from "../_shared/lahza.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const REFUNDABLE_STATUSES = new Set(["pending", "active"]);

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
    const { data: userRes } = await userClient.auth.getUser();
    const user = userRes.user;
    if (!user) throw new Error("Not authenticated");

    const { order_id } = await req.json();
    if (!order_id) throw new Error("order_id required");

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: order, error } = await admin
      .from("orders")
      .select("id,buyer_id,seller_id,stripe_payment_intent_id,status,price,payment_provider,lahza_reference")
      .eq("id", order_id)
      .maybeSingle();
    if (error || !order) throw new Error("Order not found");

    if (order.buyer_id !== user.id) {
      throw new Error("Only the buyer can request a refund for this order");
    }
    if (!REFUNDABLE_STATUSES.has(order.status)) {
      throw new Error(`Orders with status "${order.status}" can no longer be refunded through this flow`);
    }
    if (!order.stripe_payment_intent_id) throw new Error("Order has not been paid yet");

    if (order.payment_provider === "lahza") {
      // The platform collected the whole payment, so Lahza refunds it in
      // full from the platform's balance. Lahza queues refunds and documents
      // no webhook for them, so the wallet is reversed as soon as Lahza
      // accepts the request.
      const reference = order.lahza_reference ?? order.stripe_payment_intent_id;
      const refund = await lahzaRequest<{ id?: number | string; status?: string }>("/refund", {
        method: "POST",
        body: {
          transaction: reference,
          amount: String(toMinorUnits(Number(order.price))),
          currency: "USD",
          customer_note: "Refund requested by the buyer on Sarat",
        },
      });
      const refundId = `lahza_refund:${refund?.id ?? reference}`;

      const { data: accounting, error: accountingError } =
        await admin.rpc("record_refund_accounting", {
          p_order_id: order.id,
          p_refund_id: refundId,
          p_payment_intent_id: order.stripe_payment_intent_id,
          p_refund_amount: Number(order.price),
          p_currency: "usd",
        });
      if (accountingError || !accounting?.success) {
        console.error("Lahza refund accounting failed:", accountingError);
        throw new Error(
          "Refund was accepted by Lahza but wallet accounting failed. Manual reconciliation is required.",
        );
      }

      return new Response(JSON.stringify({ ok: true, refund_id: refundId, accounting }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!stripeKey) throw new Error("Stripe is not configured");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    // Orders are destination charges: the seller's share was transferred to
    // their connected account at payment time. Without reverse_transfer the
    // platform refunds the buyer from its own balance and the seller keeps
    // the money, while our ledger already reverses the seller's earning.
    // refund_application_fee returns the platform commission as well, so the
    // buyer is made whole from the seller's share plus the platform fee.
    const refund = await stripe.refunds.create({
      payment_intent: order.stripe_payment_intent_id,
      reason: "requested_by_customer",
      reverse_transfer: true,
      refund_application_fee: true,
    });

    const { data: accounting, error: accountingError } =
      await admin.rpc("record_refund_accounting", {
        p_order_id: order.id,
        p_refund_id: refund.id,
        p_payment_intent_id: order.stripe_payment_intent_id,
        p_refund_amount: Number(order.price),
        p_currency: "usd",
      });

    if (accountingError) {
      console.error("Refund accounting failed:", accountingError);
      throw new Error(
        "Refund was processed by Stripe but wallet accounting failed. Manual reconciliation is required.",
      );
    }

    if (!accounting?.success) {
      throw new Error("Refund accounting could not be completed.");
    }

    return new Response(JSON.stringify({ ok: true, refund_id: refund.id, accounting }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
