import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

/**
 * Emails the store owner about a new order. The cart calls this right after
 * place_store_order succeeds. Each order is emailed once (owner_notified_at)
 * and only while it is fresh, so replaying the call sends nothing.
 *
 * Secrets: RESEND_API_KEY and STORE_OWNER_EMAIL. Without them the function
 * does nothing. STORE_EMAIL_FROM is optional: Resend's shared sender
 * (onboarding@resend.dev) only delivers to the Resend account's own address,
 * which is enough for owner notifications until a domain is verified.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FRESH_MINUTES = 30;

const STATUS_COUNTRY: Record<string, string> = { SA: "السعودية", AE: "الإمارات" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Secrets pasted from a browser can carry invisible characters (direction marks,
// non-breaking spaces). API keys and email addresses are plain ASCII, so keep
// only printable ASCII; otherwise fetch rejects the Authorization header.
function cleanSecret(value: string | undefined) {
  return (value ?? "").replace(/[^\x21-\x7E]/g, "");
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Line = { name?: string; quantity?: number; unit_price?: number; supplier_sku?: string | null };

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const apiKey = cleanSecret(Deno.env.get("RESEND_API_KEY"));
    const ownerEmail = cleanSecret(Deno.env.get("STORE_OWNER_EMAIL"));
    if (!apiKey || !ownerEmail) return json({ ok: true, skipped: "not_configured" });

    const { order_id } = await req.json().catch(() => ({}));
    if (typeof order_id !== "string" || !/^[0-9a-f-]{36}$/i.test(order_id)) {
      return json({ error: "order_id required" }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Claim the order first so two calls can't both send.
    const freshSince = new Date(Date.now() - FRESH_MINUTES * 60_000).toISOString();
    const { data: order, error } = await admin
      .from("store_orders")
      .update({ owner_notified_at: new Date().toISOString() })
      .eq("id", order_id)
      .is("owner_notified_at", null)
      .gte("created_at", freshSince)
      .select("order_number,customer_name,phone,country,city,address,notes,currency,items,total")
      .maybeSingle();
    if (error) throw error;
    if (!order) return json({ ok: true, skipped: "already_notified_or_stale" });

    const lines = (Array.isArray(order.items) ? order.items : []) as Line[];
    const rows = lines
      .map(
        (l) =>
          `<li>${escapeHtml(l.name)} × ${escapeHtml(l.quantity)}${l.supplier_sku ? ` (${escapeHtml(l.supplier_sku)})` : ""}</li>`,
      )
      .join("");
    const siteUrl = cleanSecret(Deno.env.get("STORE_SITE_URL")).replace(/\/+$/, "");
    const html = `
      <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.7">
        <h2>طلب جديد رقم ${escapeHtml(order.order_number)}</h2>
        <p><b>الإجمالي:</b> ${escapeHtml(order.total)} ${escapeHtml(order.currency)} (الدفع عند الاستلام)</p>
        <p><b>الزبون:</b> ${escapeHtml(order.customer_name)} · <span dir="ltr">${escapeHtml(order.phone)}</span></p>
        <p><b>العنوان:</b> ${escapeHtml(STATUS_COUNTRY[order.country] ?? order.country)}، ${escapeHtml(order.city)}، ${escapeHtml(order.address)}</p>
        ${order.notes ? `<p><b>ملاحظات:</b> ${escapeHtml(order.notes)}</p>` : ""}
        <ul>${rows}</ul>
        ${siteUrl ? `<p><a href="${escapeHtml(siteUrl)}/admin/store">افتح لوحة الطلبات</a></p>` : ""}
      </div>`;

    // Release the claim if sending fails, so a later call can retry.
    const release = () =>
      admin.from("store_orders").update({ owner_notified_at: null }).eq("id", order_id);

    let res: Response;
    try {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: Deno.env.get("STORE_EMAIL_FROM") ?? "Sarat Store <onboarding@resend.dev>",
          to: [ownerEmail],
          subject: `طلب جديد #${order.order_number} — ${order.total} ${order.currency}`,
          html,
        }),
      });
    } catch (err) {
      await release();
      throw err;
    }

    if (!res.ok) {
      console.error("Resend failed:", res.status, await res.text());
      await release();
      return json({ ok: false }, 502);
    }

    return json({ ok: true });
  } catch (err) {
    console.error("store-order-notify failed:", err);
    return json({ ok: false }, 500);
  }
});
