import { supabase } from "@/integrations/supabase/client";

export type OrderAction = "deliver" | "request_revision" | "complete" | "resubmit";

export async function runOrderAction(orderId: string, action: OrderAction, message?: string) {
  const { data, error } = await supabase.functions.invoke("order-workflow", {
    body: { order_id: orderId, action, message: message?.trim() || undefined },
  });
  if (error) {
    // Surface the function's own error message instead of the generic HTTP one.
    const context = (error as { context?: Response }).context;
    const payload = context ? await context.json().catch(() => null) : null;
    throw new Error(payload?.error ?? "تعذر تنفيذ العملية");
  }
  // order-workflow returns { success: true, status } on success.
  if (!data?.success) throw new Error(data?.error ?? "تعذر تنفيذ العملية");
  return data as { success: true; status: string };
}
