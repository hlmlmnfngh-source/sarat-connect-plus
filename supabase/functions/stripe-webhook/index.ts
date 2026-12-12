import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "stripe-signature, content-type",
};

type SellerPlan = "free" | "pro" | "business";

/**
 * The plan is derived from the Stripe price on the subscription, never from
 * metadata, so a tampered checkout cannot grant a higher plan.
 */
function planForPrice(priceId: string | undefined): SellerPlan {
  if (priceId && priceId === Deno.env.get("STRIPE_PRICE_BUSINESS")) return "business";
  if (priceId && priceId === Deno.env.get("STRIPE_PRICE_PRO")) return "pro";
  return "free";
}

/**
 * Marks the paid proposal accepted, rejects the project's other pending
 * proposals and moves the project to in_progress. Idempotent, so a redelivered
 * webhook is harmless. Failures are logged, not thrown: the payment itself is
 * already recorded and must not be retried because of this bookkeeping.
 */
// deno-lint-ignore no-explicit-any
async function finalizeProjectHire(
  admin: any,
  projectId: string,
  sellerId: string,
  proposalId: string | null,
) {
  let query = admin
    .from("proposals")
    .select("id")
    .eq("project_id", projectId)
    .eq("freelancer_id", sellerId);
  if (proposalId) query = query.eq("id", proposalId);
  const { data: paid, error: findError } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (findError || !paid) {
    console.error("Paid proposal not found for project", projectId, findError);
    return;
  }

  const { error: acceptError } = await admin
    .from("proposals")
    .update({ status: "accepted" })
    .eq("id", paid.id);
  if (acceptError) console.error("Failed to accept paid proposal:", acceptError);

  const { error: rejectError } = await admin
    .from("proposals")
    .update({ status: "rejected" })
    .eq("project_id", projectId)
    .neq("id", paid.id)
    .in("status", ["pending", "accepted"]);
  if (rejectError) console.error("Failed to reject other proposals:", rejectError);

  const { error: projectError } = await admin
    .from("projects")
    .update({ status: "in_progress" })
    .eq("id", projectId)
    .eq("status", "open");
  if (projectError) console.error("Failed to start project:", projectError);
}

/**
 * Re-reads the subscription from Stripe and upserts seller_subscriptions.
 * Reading the current state (instead of trusting the event payload) makes
 * out-of-order and replayed events harmless.
 */
async function syncSubscription(
  stripe: Stripe,
  // deno-lint-ignore no-explicit-any
  admin: any,
  subscriptionId: string,
) {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const userId = sub.metadata?.user_id;
  if (!userId) {
    console.warn(`Subscription ${sub.id} has no user_id metadata; skipping`);
    return;
  }

  const item = sub.items.data[0];
  const plan = planForPrice(item?.price?.id);
  if (plan === "free") {
    console.warn(`Subscription ${sub.id} uses an unknown price ${item?.price?.id}`);
  }
  const periodEnd = item?.current_period_end;
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const { error } = await admin.from("seller_subscriptions").upsert(
    {
      user_id: userId,
      plan,
      status: sub.status,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      current_period_end: periodEnd
        ? new Date(periodEnd * 1000).toISOString()
        : null,
      cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!stripeKey || !webhookSecret || !supabaseUrl || !serviceKey) {
    console.error("Missing required environment variables");

    return new Response("Server configuration error", {
      status: 500,
      headers: corsHeaders,
    });
  }

  const stripe = new Stripe(stripeKey, {
    apiVersion: "2025-08-27.basil",
  });

  const admin = createClient(supabaseUrl, serviceKey);

  const signature = req.headers.get("stripe-signature");
  const body = await req.text();

  if (!signature) {
    return new Response("Missing signature", {
      status: 400,
      headers: corsHeaders,
    });
  }

  /*
   * Stripe signs platform events and connected-account (Connect) events
   * with different endpoint secrets. Both endpoints point here, so accept
   * either. STRIPE_CONNECT_WEBHOOK_SECRET is optional.
   */
  const secrets = [
    webhookSecret,
    Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET"),
  ].filter((s): s is string => Boolean(s));

  let event: Stripe.Event | null = null;

  for (const secret of secrets) {
    try {
      event = await stripe.webhooks.constructEventAsync(
        body,
        signature,
        secret,
      );
      break;
    } catch {
      // Try the next secret.
    }
  }

  if (!event) {
    console.error("Stripe signature verification failed for all configured secrets");

    return new Response("Invalid signature", {
      status: 400,
      headers: corsHeaders,
    });
  }

  /*
   * Quick duplicate check.
   *
   * The database function used for successful payments also has
   * its own idempotency protection, so this check is only an
   * early exit for already-processed events.
   */
  const { data: existingEvent, error: existingEventError } = await admin
    .from("stripe_events")
    .select("id")
    .eq("id", event.id)
    .maybeSingle();

  if (existingEventError) {
    console.error(
      "Failed to check Stripe event:",
      existingEventError,
    );

    return new Response("Database error", {
      status: 500,
      headers: corsHeaders,
    });
  }

  if (existingEvent) {
    return new Response(
      JSON.stringify({
        received: true,
        duplicate: true,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }

  try {
    switch (event.type) {
      /*
       * ==========================================
       * SUCCESSFUL CHECKOUT
       * ==========================================
       *
       * Financial processing is delegated to the
       * atomic database function:
       *
       * record_seller_pending_payment
       *
       * That function:
       * - validates the order
       * - validates the payment amount
       * - records the Stripe event
       * - activates the order
       * - records buyer purchase
       * - calculates the seller share from the order's stored commission_rate
       * - adds seller amount to pending balance
       * - writes wallet ledger entry
       */
      case "checkout.session.completed": {
        const session =
          event.data.object as Stripe.Checkout.Session;

        // Seller plan purchase: no order involved.
        if (session.mode === "subscription") {
          const subscriptionId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id;
          if (subscriptionId) {
            await syncSubscription(stripe, admin, subscriptionId);
          }
          break;
        }

        const orderId = session.metadata?.order_id;

        if (!orderId) {
          throw new Error(
            "checkout.session.completed is missing order_id",
          );
        }

        const gross = (session.amount_total ?? 0) / 100;

        const currency = (
          session.currency ?? "usd"
        ).toLowerCase();

        const paymentIntent =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        /*
         * We only record the financial transaction when
         * Stripe confirms the payment as paid.
         */
        if (session.payment_status === "paid") {
          const { data: walletResult, error: walletError } =
            await admin.rpc(
              "record_seller_pending_payment",
              {
                p_order_id: orderId,
                p_stripe_event_id: event.id,
                p_stripe_session_id: session.id,
                p_stripe_payment_intent_id: paymentIntent,
                p_gross_amount: gross,
                p_currency: currency,
              },
            );

          if (walletError) {
            console.error(
              "Failed to record seller pending payment:",
              walletError,
            );

            throw walletError;
          }

          console.log(
            "Wallet payment result:",
            walletResult,
          );

          /*
           * Notify seller only after the financial
           * operation succeeds.
           */
          const { data: order, error: orderError } =
            await admin
              .from("orders")
              .select("seller_id,project_id")
              .eq("id", orderId)
              .maybeSingle();

          /*
           * Project hire: only now that the payment is confirmed, accept the
           * paid proposal, reject the other open ones and start the project.
           * Doing this before payment left every other offer rejected when
           * the buyer cancelled the checkout.
           */
          if (order?.project_id && order.seller_id) {
            await finalizeProjectHire(
              admin,
              order.project_id,
              order.seller_id,
              session.metadata?.proposal_id ?? null,
            );
          }

          if (orderError) {
            console.error(
              "Failed to load order seller:",
              orderError,
            );
          } else if (order?.seller_id) {
            const { error: notificationError } =
              await admin
                .from("notifications")
                .insert({
                  user_id: order.seller_id,
                  type: "payment",
                  title: "تم استلام طلب جديد",
                  message:
                    "تم تأكيد الدفع ويمكنك البدء بتنفيذ الطلب.",
                  link: "/orders",
                  is_read: false,
                });

            if (notificationError) {
              console.error(
                "Failed to create seller notification:",
                notificationError,
              );
            }
          }
        }

        break;
      }

      /*
       * ==========================================
       * CHECKOUT EXPIRED / PAYMENT FAILED
       * ==========================================
       */
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const session =
          event.data.object as Stripe.Checkout.Session;

        const orderId = session.metadata?.order_id;

        if (orderId) {
          const { error } = await admin
            .from("orders")
            .update({
              status: "cancelled",
            })
            .eq("id", orderId)
            .eq("status", "pending");

          if (error) {
            throw error;
          }
        }

        break;
      }

      /*
       * ==========================================
       * REFUND
       * ==========================================
       *
       * Refund accounting will be connected to the
       * wallet ledger in the next financial step.
       */
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntent =
          typeof charge.payment_intent === "string"
            ? charge.payment_intent
            : charge.payment_intent?.id;
        if (!paymentIntent) break;

        const { data: order, error: orderError } = await admin
          .from("orders")
          .select("id,price")
          .eq("stripe_payment_intent_id", paymentIntent)
          .maybeSingle();

        if (orderError) throw orderError;
        if (order) {
          const refundId = charge.refunds?.data?.[0]?.id;
          const refundAmount = (charge.amount_refunded ?? 0) / 100;
          if (!refundId || refundAmount <= 0) {
            throw new Error("Refund event is missing refund amount or refund id");
          }

          const { data: accounting, error: accountingError } =
            await admin.rpc("record_refund_accounting", {
              p_order_id: order.id,
              p_refund_id: refundId,
              p_payment_intent_id: paymentIntent,
              p_refund_amount: refundAmount,
              p_currency: (charge.currency ?? "usd").toLowerCase(),
            });

          if (accountingError) throw accountingError;
          if (!accounting?.success) {
            throw new Error("Refund accounting could not be completed");
          }
        }
        break;
      }
      case "account.updated": {
        const account =
          event.data.object as Stripe.Account;

        /*
         * Sellers are Accounts v2 "recipient" accounts: the platform takes
         * the payment and transfers the seller's share, so they never get
         * charges_enabled. They are ready when the transfers capability is
         * active. Legacy v1 accounts keep the old charges/payouts rule.
         */
        const transfersActive =
          account.capabilities?.transfers === "active";

        const chargesEnabled =
          Boolean(account.charges_enabled) || transfersActive;

        const payoutsEnabled =
          Boolean(account.payouts_enabled) || transfersActive;

        const onboarded =
          transfersActive ||
          (Boolean(account.details_submitted) &&
            chargesEnabled &&
            payoutsEnabled);

        const { error } = await admin
          .from("profiles")
          .update({
            stripe_charges_enabled: chargesEnabled,
            stripe_payouts_enabled: payoutsEnabled,
            stripe_onboarded: onboarded,
          })
          .eq(
            "stripe_account_id",
            account.id,
          );

        if (error) {
          throw error;
        }

        break;
      }

      /*
       * ==========================================
       * SELLER SUBSCRIPTIONS
       * ==========================================
       */
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await syncSubscription(stripe, admin, sub.id);
        break;
      }

      default:
        break;
    }

    /*
     * Record the event after successful processing.
     *
     * A paid order checkout is already recorded atomically by
     * record_seller_pending_payment; subscription checkouts are not.
     */
    const recordedByPaymentFunction =
      event.type === "checkout.session.completed" &&
      (event.data.object as Stripe.Checkout.Session).mode !== "subscription";

    if (!recordedByPaymentFunction) {
      const { error: eventInsertError } =
        await admin
          .from("stripe_events")
          .insert({
            id: event.id,
            type: event.type,
          });

      if (eventInsertError) {
        /*
         * If another concurrent delivery already inserted
         * the event, it is safe to treat it as processed.
         */
        if (eventInsertError.code !== "23505") {
          throw eventInsertError;
        }
      }
    }

    return new Response(
      JSON.stringify({
        received: true,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    console.error(
      "Stripe webhook handler error:",
      error,
    );

    return new Response("Webhook processing error", {
      status: 500,
      headers: corsHeaders,
    });
  }
});