import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type SellerPlan = "free" | "pro" | "business";

/**
 * Display copy only. The authoritative values live in the database
 * (plan_commission_rate / services_enforce_plan_limit) and are applied
 * server-side at checkout and on service activation.
 */
export const PLANS: Record<SellerPlan, { name: string; commission: number; maxActiveServices: number | null }> = {
  free: { name: "المجاني", commission: 0.2, maxActiveServices: 3 },
  pro: { name: "المحترف", commission: 0.15, maxActiveServices: null },
  business: { name: "الأعمال", commission: 0.1, maxActiveServices: null },
};

const ACTIVE = new Set(["active", "trialing"]);

export type SellerSubscription = {
  plan: SellerPlan;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  /** True when a Stripe subscription exists that the billing portal can manage. */
  manageable: boolean;
};

/** The signed-in seller's effective plan (falls back to free). */
export function useSellerPlan(userId: string | undefined) {
  return useQuery({
    queryKey: ["seller-plan", userId ?? ""],
    enabled: Boolean(userId),
    queryFn: async (): Promise<SellerSubscription> => {
      const { data, error } = await supabase
        .from("seller_subscriptions")
        .select("plan,status,current_period_end,cancel_at_period_end,stripe_customer_id")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      const effective: SellerPlan = data && ACTIVE.has(data.status) ? (data.plan as SellerPlan) : "free";
      return {
        plan: effective,
        status: data?.status ?? "inactive",
        current_period_end: data?.current_period_end ?? null,
        cancel_at_period_end: Boolean(data?.cancel_at_period_end),
        manageable: Boolean(data?.stripe_customer_id),
      };
    },
  });
}

async function invokeBilling(body: Record<string, unknown>): Promise<string> {
  const { data, error } = await supabase.functions.invoke("seller-billing", { body });
  if (error) {
    // Surface the function's own error message instead of the generic HTTP one.
    const context = (error as { context?: Response }).context;
    const payload = context ? await context.json().catch(() => null) : null;
    throw new Error(payload?.error ?? error.message);
  }
  if (!data?.url) throw new Error("No billing URL returned");
  return data.url as string;
}

export async function startPlanCheckout(plan: Exclude<SellerPlan, "free">) {
  window.location.href = await invokeBilling({ action: "checkout", plan });
}

export async function openBillingPortal() {
  window.location.href = await invokeBilling({ action: "portal" });
}

/** Maps database errors from service writes to a user-facing Arabic message. */
export function serviceWriteErrorMessage(message: string): string {
  if (message.includes("SERVICE_LIMIT_REACHED")) {
    return "وصلت إلى الحد الأقصى للخطة المجانية (3 خدمات نشطة). احفظ الخدمة كمسودة أو رقِّ خطتك من صفحة الأسعار.";
  }
  return message;
}

export function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}
