import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

/**
 * Seller plan billing.
 *
 *   { action: "checkout", plan: "pro" | "business" }  -> Stripe Checkout URL
 *   { action: "portal" }                              -> Stripe Billing Portal URL
 *
 * Plan state is written only by stripe-webhook (customer.subscription.*),
 * never here, so a checkout that is abandoned grants nothing.
 *
 * Required secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_PRO, STRIPE_PRICE_BUSINESS.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type Body = { action?: "checkout" | "portal"; plan?: "pro" | "business" };

const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("Stripe is not configured");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Not authenticated");
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userRes, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userRes.user?.email) throw new Error("Not authenticated");
    const user = userRes.user;

    const origin = req.headers.get("origin");
    if (!origin) throw new Error("Missing origin");

    const admin = createClient(supabaseUrl, serviceKey);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const body: Body = await req.json();

    const { data: current, error: currentErr } = await admin
      .from("seller_subscriptions")
      .select("plan,status,stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (currentErr) throw new Error("Could not load your current plan");

    if (body.action === "portal") {
      if (!current?.stripe_customer_id) throw new Error("No subscription to manage");
      const portal = await stripe.billingPortal.sessions.create({
        customer: current.stripe_customer_id,
        return_url: `${origin}/pricing`,
      });
      return json({ url: portal.url });
    }

    if (body.action !== "checkout") throw new Error("Unknown action");
    if (body.plan !== "pro" && body.plan !== "business") throw new Error("Unknown plan");

    // One subscription per seller; upgrades/downgrades go through the portal.
    if (current && ACTIVE_STATUSES.has(current.status)) {
      throw new Error("You already have an active plan. Manage it from the billing portal.");
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("account_type")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.account_type === "buyer") {
      throw new Error("Seller plans are only available to seller accounts");
    }

    const priceId = Deno.env.get(
      body.plan === "business" ? "STRIPE_PRICE_BUSINESS" : "STRIPE_PRICE_PRO",
    );
    if (!priceId) throw new Error("This plan is not available yet");

    let customerId = current?.stripe_customer_id ?? undefined;
    if (!customerId) {
      const existing = await stripe.customers.list({ email: user.email, limit: 1 });
      customerId = existing.data[0]?.id;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      client_reference_id: user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id } },
      metadata: { user_id: user.id, kind: "seller_plan" },
      success_url: `${origin}/pricing?subscribed=1`,
      cancel_url: `${origin}/pricing`,
    });

    return json({ url: session.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return json({ error: message }, 400);
  }
});
