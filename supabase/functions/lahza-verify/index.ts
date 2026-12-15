import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { toMinorUnits, verifyLahzaTransaction } from "../_shared/lahza.ts";
import { finalizeProjectHire } from "../_shared/hire.ts";

/**
 * Confirms a Lahza payment and activates its order.
 *
 * Lahza documents no webhooks, so the buyer's return page (/payment/lahza)
 * calls this with the order id, and the buyer's order list calls it again for
 * any order still pending. The payment is read back from Lahza with the
 * secret key; nothing the browser sends is trusted beyond the order id.
 * Recording goes through record_seller_pending_payment, which is idempotent,
 * so repeated calls are harmless.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// "abandoned" means the buyer left the payment page; they can still come back
// and pay, so the order stays pending for it.
const FAILED_STATUSES = new Set(["failed", "reversed"]);

/** An error whose message is safe to show the buyer. */
class PublicError extends Error {}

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

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Not authenticated" }, 401);
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userRes } = await userClient.auth.getUser();
    const user = userRes.user;
    if (!user) return json({ error: "Not authenticated" }, 401);

    const { order_id } = await req.json().catch(() => ({}));
    if (typeof order_id !== "string" || !order_id) return json({ error: "order_id required" }, 400);

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: order, error: orderErr } = await admin
      .from("orders")
      .select("id,buyer_id,seller_id,project_id,proposal_id,price,status,payment_provider,lahza_reference,refunded_at")
      .eq("id", order_id)
      .maybeSingle();
    if (orderErr || !order) return json({ error: "Order not found" }, 404);

    if (order.buyer_id !== user.id) {
      const { data: role } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["admin", "moderator"])
        .maybeSingle();
      if (!role) return json({ error: "Order not found" }, 404);
    }

    if (order.payment_provider !== "lahza" || !order.lahza_reference) {
      return json({ error: "This order was not paid through Lahza" }, 400);
    }
    // A cancelled order is checked too: if the buyer paid after all, the
    // payment must still be recorded rather than kept with no order.
    if (order.refunded_at || (order.status !== "pending" && order.status !== "cancelled")) {
      return json({ status: order.refunded_at ? "refunded" : "paid", order_id: order.id });
    }

    const reference = order.lahza_reference as string;
    const tx = await verifyLahzaTransaction(reference);
    const txStatus = String(tx?.status ?? "").toLowerCase();

    if (txStatus === "success") {
      const paidMinor = Number(tx.amount);
      const expectedMinor = toMinorUnits(Number(order.price));
      const currency = String(tx.currency ?? "").toLowerCase();
      if (currency !== "usd" || paidMinor !== expectedMinor) {
        console.error("Lahza amount or currency mismatch", {
          order: order.id, reference, paidMinor, expectedMinor, currency,
        });
        return json({ status: "mismatch", order_id: order.id }, 409);
      }

      const { data: walletResult, error: walletError } = await admin.rpc(
        "record_seller_pending_payment",
        {
          p_order_id: order.id,
          p_stripe_event_id: `lahza:${reference}`,
          p_stripe_session_id: reference,
          p_stripe_payment_intent_id: String(tx.id ?? reference),
          p_gross_amount: Number(order.price),
          p_currency: "usd",
        },
      );
      if (walletError) {
        console.error("Failed to record Lahza payment:", walletError);
        throw new PublicError("Payment received but could not be recorded. Please contact support.");
      }

      const duplicate = Boolean((walletResult as { duplicate?: boolean } | null)?.duplicate);
      if (!duplicate) {
        if (order.project_id && order.seller_id) {
          await finalizeProjectHire(admin, order.project_id, order.seller_id, order.proposal_id ?? null);
        }
        const { error: notificationError } = await admin.from("notifications").insert({
          user_id: order.seller_id,
          type: "payment",
          title: "تم استلام طلب جديد",
          message: "تم تأكيد الدفع ويمكنك البدء بتنفيذ الطلب.",
          link: "/orders",
          is_read: false,
        });
        if (notificationError) console.error("Failed to notify seller:", notificationError);
      }

      return json({ status: "paid", order_id: order.id });
    }

    if (order.status === "cancelled") {
      return json({ status: "failed", order_id: order.id });
    }

    if (FAILED_STATUSES.has(txStatus)) {
      const { error: cancelError } = await admin
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order.id)
        .eq("status", "pending");
      if (cancelError) console.error("Failed to cancel unpaid Lahza order:", cancelError);
      return json({ status: "failed", order_id: order.id });
    }

    return json({ status: "processing", order_id: order.id });
  } catch (err) {
    // Lahza and database errors stay in the logs; the buyer gets a short
    // message they can act on.
    console.error("lahza-verify failed:", err);
    const message = err instanceof PublicError
      ? err.message
      : "Could not confirm the payment right now. Please try again in a minute.";
    return json({ error: message }, 400);
  }
});
