import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Sellers are Stripe Connect accounts created with the Accounts v2 API using
 * the `recipient` configuration: the platform takes the payment (destination
 * charge) and transfers the seller's share to their Stripe balance. New
 * platforms can no longer create Accounts v1 (`type: "express"`) accounts.
 *
 * A recipient account never has `charges_enabled`; it is ready to be paid
 * when its `stripe_balance.stripe_transfers` capability is `active`.
 */
type CapabilityStatus = "active" | "pending" | "restricted" | "unsupported" | string;

type V2Account = {
  id: string;
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: { requested?: boolean; status?: CapabilityStatus };
        };
      };
    };
  };
};

function transfersStatus(account: V2Account): CapabilityStatus | undefined {
  return account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
}

/** Current seller's Stripe Connect payout status. */
export const getPayoutStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("stripe_account_id,stripe_charges_enabled,stripe_payouts_enabled,stripe_onboarded")
      .eq("id", context.userId)
      .maybeSingle();
    return {
      hasAccount: Boolean(data?.stripe_account_id),
      chargesEnabled: Boolean(data?.stripe_charges_enabled),
      payoutsEnabled: Boolean(data?.stripe_payouts_enabled),
      onboarded: Boolean(data?.stripe_onboarded),
    };
  });

/**
 * Creates (or reuses) the seller's connected account and returns a fresh
 * Stripe-hosted onboarding link. Account links are single-use and short-lived,
 * so this is called every time the seller clicks "connect".
 */
export const startConnectOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const country = (input as { country?: unknown } | null)?.country;
    if (country === undefined) return { country: undefined };
    if (typeof country !== "string" || !/^[a-z]{2}$/i.test(country)) {
      throw new Error("Choose the country where you will receive payouts.");
    }
    return { country: country.toLowerCase() };
  })
  .handler(async ({ context, data }) => {
    const { stripeV2Request } = await import("@/lib/stripe.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const origin = new URL(getRequest().url).origin;

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("stripe_account_id,full_name")
      .eq("id", context.userId)
      .maybeSingle();

    let accountId = profile?.stripe_account_id ?? null;

    if (!accountId) {
      const email = context.claims?.email;
      if (!email) throw new Error("Your account needs an email address before connecting payouts.");
      // Stripe requires the country up front for recipient accounts and it
      // cannot be changed later, so the seller chooses it.
      if (!data.country) throw new Error("Choose the country where you will receive payouts.");

      const account = await stripeV2Request<V2Account>("POST", "core/accounts", {
        contact_email: email,
        ...(profile?.full_name ? { display_name: profile.full_name } : {}),
        dashboard: "express",
        identity: { country: data.country, entity_type: "individual" },
        defaults: {
          responsibilities: { fees_collector: "application", losses_collector: "application" },
        },
        configuration: {
          recipient: {
            capabilities: { stripe_balance: { stripe_transfers: { requested: true } } },
          },
        },
        metadata: { sarat_user_id: context.userId },
      });
      accountId = account.id;
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ stripe_account_id: accountId })
        .eq("id", context.userId);
      if (error) throw new Error("Could not save your payout account.");
    }

    const link = await stripeV2Request<{ url: string }>("POST", "core/account_links", {
      account: accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          configurations: ["recipient"],
          refresh_url: `${origin}/wallet?connect=refresh`,
          return_url: `${origin}/wallet?connect=return`,
        },
      },
    });

    return { url: link.url };
  });

/**
 * Pulls the live account state from Stripe and syncs the flags. Used when the
 * seller lands back on /wallet, so the UI is correct without waiting for a
 * webhook.
 */
export const syncPayoutStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { stripeV2Request } = await import("@/lib/stripe.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("stripe_account_id")
      .eq("id", context.userId)
      .maybeSingle();
    if (!profile?.stripe_account_id) {
      return { hasAccount: false, chargesEnabled: false, payoutsEnabled: false, onboarded: false };
    }

    const account = await stripeV2Request<V2Account>(
      "GET",
      `core/accounts/${profile.stripe_account_id}?include=configuration.recipient`,
    );
    // The platform takes the payment and transfers the seller's share, so
    // "can be paid" and "can be paid out" both mean the transfers capability
    // is active.
    const ready = transfersStatus(account) === "active";

    await supabaseAdmin
      .from("profiles")
      .update({
        stripe_charges_enabled: ready,
        stripe_payouts_enabled: ready,
        stripe_onboarded: ready,
      })
      .eq("id", context.userId);

    return { hasAccount: true, chargesEnabled: ready, payoutsEnabled: ready, onboarded: ready };
  });
