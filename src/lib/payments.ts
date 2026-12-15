import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type PaymentProvider = "stripe" | "lahza";

/** Which provider takes new payments (payment_settings.provider). */
export function usePaymentProvider() {
  return useQuery({
    queryKey: ["payment-provider"],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<PaymentProvider> => {
      const { data, error } = await supabase.rpc("current_payment_provider");
      if (error) throw error;
      return data === "lahza" ? "lahza" : "stripe";
    },
  });
}

/**
 * Whether the seller can be paid right now: an onboarded Stripe account, or
 * saved payout details when Lahza is the provider.
 */
export async function fetchSellerPaymentReady(sellerId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("seller_payment_ready", { p_seller_id: sellerId });
  if (error) throw error;
  return Boolean(data);
}

export function useSellerPaymentReady(sellerId: string | undefined) {
  return useQuery({
    queryKey: ["seller-payment-ready", sellerId ?? ""],
    enabled: Boolean(sellerId),
    queryFn: () => fetchSellerPaymentReady(sellerId!),
  });
}

export type LahzaVerifyStatus = "paid" | "processing" | "failed" | "mismatch" | "refunded";

/** Asks the server to read the payment back from Lahza and record it. */
export async function verifyLahzaPayment(orderId: string): Promise<LahzaVerifyStatus> {
  const { data, error } = await supabase.functions.invoke("lahza-verify", {
    body: { order_id: orderId },
  });
  // A 409 still carries the status in its body.
  if (error) {
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        const body = (await ctx.clone().json()) as { status?: LahzaVerifyStatus; error?: string };
        if (body?.status) return body.status;
        if (body?.error) throw new Error(body.error);
      } catch (parseError) {
        if (parseError instanceof Error && parseError.message) throw parseError;
      }
    }
    throw error;
  }
  return (data?.status ?? "processing") as LahzaVerifyStatus;
}
