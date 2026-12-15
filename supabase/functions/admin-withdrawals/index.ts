import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

/**
 * Staff tool for paying seller withdrawals by hand (Lahza has no payouts).
 *  - list: withdrawal requests with the seller's saved payout details
 *  - mark_paid: staff sent the bank transfer; the balance was already taken
 *    off the wallet when the seller asked
 *  - reject: puts the amount back on the seller's available balance
 */

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const admin = createClient(url, service);
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const { data: role } = await admin.from("user_roles").select("role")
    .eq("user_id", user.id).in("role", ["admin", "moderator"]).maybeSingle();
  if (!role) return json({ error: "ليس لديك صلاحية الإدارة" }, 403);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "list");

    if (action === "list") {
      const status = String(body.status ?? "pending");
      let query = admin.from("withdrawal_requests")
        .select("id,user_id,amount,status,notes,created_at,processed_at")
        .order("created_at", { ascending: true })
        .limit(200);
      if (status === "pending") query = query.in("status", ["pending", "approved"]);
      else if (status !== "all") query = query.eq("status", status);
      const { data: requests, error } = await query;
      if (error) throw error;

      const ids = [...new Set((requests ?? []).map((r) => r.user_id))];
      const [{ data: profiles }, { data: payouts }] = await Promise.all([
        ids.length
          ? admin.from("profiles").select("id,username,full_name").in("id", ids)
          : Promise.resolve({ data: [] }),
        ids.length
          ? admin.from("seller_payout_details")
            .select("user_id,account_holder,bank_name,account_number,phone,notes")
            .in("user_id", ids)
          : Promise.resolve({ data: [] }),
      ]);
      // deno-lint-ignore no-explicit-any
      const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
      // deno-lint-ignore no-explicit-any
      const payoutById = new Map((payouts ?? []).map((p: any) => [p.user_id, p]));

      return json({
        requests: (requests ?? []).map((r) => ({
          ...r,
          profile: byId.get(r.user_id) ?? null,
          payout: payoutById.get(r.user_id) ?? null,
        })),
      });
    }

    const id = String(body.id ?? "");
    if (!id) return json({ error: "id required" }, 400);
    const { data: request, error: reqErr } = await admin.from("withdrawal_requests")
      .select("id,user_id,amount,status").eq("id", id).maybeSingle();
    if (reqErr || !request) return json({ error: "Withdrawal request not found" }, 404);

    const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";

    if (action === "mark_paid") {
      if (!["pending", "approved"].includes(request.status)) {
        return json({ error: "This request is no longer open" }, 409);
      }
      const { error } = await admin.from("withdrawal_requests")
        .update({ status: "paid", processed_at: new Date().toISOString(), notes: note || null })
        .eq("id", id)
        .in("status", ["pending", "approved"]);
      if (error) throw error;
      await admin.from("notifications").insert({
        user_id: request.user_id,
        type: "payment",
        title: "تم تحويل طلب السحب",
        message: `حوّلنا ${Number(request.amount).toFixed(2)}$ إلى حسابك البنكي.`,
        link: "/wallet",
        is_read: false,
      });
      return json({ ok: true });
    }

    if (action === "reject") {
      const { data, error } = await admin.rpc("reverse_withdrawal", {
        p_withdrawal_id: id,
        p_reason: note || null,
      });
      if (error) throw error;
      await admin.from("notifications").insert({
        user_id: request.user_id,
        type: "payment",
        title: "تم رفض طلب السحب",
        message: note
          ? `أرجعنا المبلغ لرصيدك. السبب: ${note}`
          : "أرجعنا المبلغ لرصيدك المتاح.",
        link: "/wallet",
        is_read: false,
      });
      return json({ ok: true, result: data });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("admin-withdrawals failed:", err);
    return json({ error: "تعذّر تنفيذ العملية، جرّب مرة ثانية" }, 400);
  }
});
