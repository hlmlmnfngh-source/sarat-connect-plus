import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { PackageSearch } from "lucide-react";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice, STORE_NAME, type Country } from "@/lib/store";

const search = z.object({ n: z.coerce.number().int().positive().optional() });

export const Route = createFileRoute("/track")({
  validateSearch: (s: Record<string, unknown>) => {
    const r = search.safeParse(s);
    return r.success ? r.data : {};
  },
  head: () => ({ meta: [{ title: `تتبع طلبك — ${STORE_NAME}` }] }),
  component: TrackPage,
});

const CUSTOMER_STATUS: Record<string, string> = {
  new: "استلمنا طلبك وبنتصل فيك نأكده",
  confirmed: "تم تأكيد طلبك ويتم تجهيزه",
  shipped: "طلبك بالطريق إليك",
  delivered: "تم تسليم الطلب",
  refused: "تم إرجاع الطلب",
  returned: "تم إرجاع الطلب",
  cancelled: "تم إلغاء الطلب",
};

type Result = {
  order_number: number;
  status: string;
  created_at: string;
  total: number;
  currency: string;
};

function TrackPage() {
  const { n } = Route.useSearch();
  const [orderNumber, setOrderNumber] = useState(n ? String(n) : "");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [notFound, setNotFound] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(orderNumber.replace(/[^0-9]/g, ""));
    if (!num || phone.replace(/[^0-9]/g, "").length < 9) {
      setNotFound(true);
      setResult(null);
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc("track_store_order", {
      p_order_number: num,
      p_phone: phone,
    });
    setBusy(false);
    const row = !error && Array.isArray(data) ? (data[0] as Result | undefined) : undefined;
    setResult(row ?? null);
    setNotFound(!row);
  };

  return (
    <PageShell>
      <PageHero title="تتبع طلبك" />
      <section className="container mx-auto max-w-md px-4 py-12">
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">رقم الطلب</span>
            <input
              inputMode="numeric"
              dir="ltr"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="1001"
              className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">رقم الجوال اللي طلبت فيه</span>
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
            />
          </label>
          <Button type="submit" variant="hero" className="w-full" disabled={busy}>
            <PackageSearch className="h-4 w-4" /> تتبع
          </Button>
        </form>

        {result && (
          <div className="mt-6 rounded-2xl border border-border bg-card p-6 text-center">
            <div className="text-sm text-muted-foreground">طلب رقم #{result.order_number}</div>
            <div className="mt-2 text-lg font-extrabold text-primary">
              {CUSTOMER_STATUS[result.status] ?? CUSTOMER_STATUS.new}
            </div>
            <div className="mt-2 text-sm text-muted-foreground">
              {new Date(result.created_at).toLocaleDateString("ar-SA-u-nu-latn")} ·{" "}
              {formatPrice(result.total, (result.currency === "AED" ? "AE" : "SA") as Country)}
            </div>
          </div>
        )}
        {notFound && (
          <p className="mt-6 text-center text-sm text-destructive">
            ما لقينا طلب بهالرقم والجوال. تأكد منهم أو تواصل معنا.
          </p>
        )}
      </section>
    </PageShell>
  );
}
