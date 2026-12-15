import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type PayoutDetails = {
  account_holder: string;
  bank_name: string;
  account_number: string;
  phone: string | null;
  notes: string | null;
};

const EMPTY: PayoutDetails = {
  account_holder: "",
  bank_name: "",
  account_number: "",
  phone: "",
  notes: "",
};

/**
 * Bank details the platform transfers a seller's withdrawals to when Lahza is
 * the payment provider (Lahza has no automatic payouts). Only the seller can
 * read or change their row; staff see it on the withdrawals page.
 */
export function PayoutDetailsCard({ userId, onSaved }: { userId: string; onSaved?: () => void }) {
  const [form, setForm] = useState<PayoutDetails>(EMPTY);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("seller_payout_details")
      .select("account_holder,bank_name,account_number,phone,notes")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data) {
          setForm({ ...data, phone: data.phone ?? "", notes: data.notes ?? "" });
          setSaved(true);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const set =
    (key: keyof PayoutDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save() {
    const row = {
      user_id: userId,
      account_holder: form.account_holder.trim(),
      bank_name: form.bank_name.trim(),
      account_number: form.account_number.replace(/\s+/g, "").trim(),
      phone: form.phone?.trim() || null,
      notes: form.notes?.trim() || null,
    };
    if (
      row.account_holder.length < 2 ||
      row.bank_name.length < 2 ||
      row.account_number.length < 4
    ) {
      toast.error("اكتب اسم صاحب الحساب واسم البنك ورقم الحساب أو الآيبان");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("seller_payout_details")
      .upsert(row, { onConflict: "user_id" });
    setSaving(false);
    if (error) {
      console.error("Saving payout details failed:", error);
      toast.error("تعذّر حفظ بيانات الحساب البنكي، تأكد من البيانات وجرّب مرة ثانية");
      return;
    }
    setSaved(true);
    toast.success("تم حفظ بيانات الحساب البنكي");
    onSaved?.();
  }

  const input = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

  return (
    <section dir="rtl" className="mt-6 rounded-xl border border-border bg-card p-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-medium">حساب استلام الأرباح</div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            نحوّل لك طلبات السحب بتحويل بنكي على هذا الحساب خلال أيام العمل.
          </p>
        </div>
        {saved && (
          <span className="shrink-0 rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-600">
            محفوظ
          </span>
        )}
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-muted-foreground">جارٍ التحميل...</p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium">
            اسم صاحب الحساب كما في البنك
            <input
              className={input}
              value={form.account_holder}
              onChange={set("account_holder")}
              maxLength={120}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            اسم البنك
            <input
              className={input}
              value={form.bank_name}
              onChange={set("bank_name")}
              maxLength={120}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            رقم الحساب أو الآيبان
            <input
              className={input}
              dir="ltr"
              value={form.account_number}
              onChange={set("account_number")}
              maxLength={64}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            رقم الجوال (اختياري)
            <input
              className={input}
              dir="ltr"
              value={form.phone ?? ""}
              onChange={set("phone")}
              maxLength={30}
            />
          </label>
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            ملاحظات للتحويل (اختياري)
            <textarea
              className="min-h-16 w-full rounded-md border border-input bg-background p-3 text-sm"
              value={form.notes ?? ""}
              onChange={set("notes")}
              maxLength={300}
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {saving ? "جارٍ الحفظ..." : saved ? "تحديث البيانات" : "حفظ البيانات"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
