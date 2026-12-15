import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const MIN_WITHDRAWAL = 10;

const inputSchema = z.object({
  amount: z.number().finite().positive(),
});

export const requestWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const amount = Math.round(data.amount * 100) / 100;

    if (amount < MIN_WITHDRAWAL) {
      throw new Error(`Minimum withdrawal amount is $${MIN_WITHDRAWAL}.`);
    }

    // With Lahza the platform pays withdrawals by bank transfer, so it needs
    // the seller's payout details first.
    const { data: provider } = await supabaseAdmin.rpc("current_payment_provider");
    if (provider === "lahza") {
      const { data: payout } = await supabaseAdmin
        .from("seller_payout_details")
        .select("user_id")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!payout) {
        throw new Error("أضف بيانات حسابك البنكي في المحفظة قبل طلب السحب.");
      }
    }

    const { data: rpcResult, error } = await supabaseAdmin.rpc("request_withdrawal_internal", {
      p_user_id: context.userId,
      p_amount: amount,
    });

    if (error) {
      throw new Error(error.message || "Could not submit your withdrawal request.");
    }

    const result = rpcResult as { ok?: boolean } | null;
    if (!result?.ok) {
      throw new Error("Could not submit your withdrawal request.");
    }

    return result;
  });
