import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { usePaymentProvider } from "@/lib/payments";
import { PLANS, formatPercent, openBillingPortal, startPlanCheckout, useSellerPlan, type SellerPlan } from "@/lib/seller-plan";

export const Route = createFileRoute("/pricing")({
  validateSearch: (search: Record<string, unknown>): { subscribed?: 1 } =>
    search.subscribed === 1 || search.subscribed === "1" ? { subscribed: 1 } : {},
  head: () => ({ meta: [{ title: "الأسعار — سرعات" }, { name: "description", content: "خطط البائعين في سرعات: المجاني والمحترف والأعمال." }] }),
  component: PricingPage,
});

// Monthly prices must match the Stripe prices configured in
// STRIPE_PRICE_PRO / STRIPE_PRICE_BUSINESS.
const plans: { id: SellerPlan; price: string; tag?: string; features: string[]; highlight: boolean }[] = [
  {
    id: "free",
    price: "0",
    features: [`حتى ${PLANS.free.maxActiveServices} خدمات نشطة`, `عمولة ${formatPercent(PLANS.free.commission)} على كل طلب مكتمل`, "ملف شخصي عام"],
    highlight: false,
  },
  {
    id: "pro",
    price: "19",
    tag: "الأكثر شعبية",
    features: ["خدمات نشطة غير محدودة", `عمولة ${formatPercent(PLANS.pro.commission)} فقط`, "ظهور أعلى في نتائج تصفّح الخدمات"],
    highlight: true,
  },
  {
    id: "business",
    price: "49",
    features: ["خدمات نشطة غير محدودة", `أقل عمولة: ${formatPercent(PLANS.business.commission)}`, "أعلى أولوية ظهور في نتائج تصفّح الخدمات"],
    highlight: false,
  },
];

function PricingPage() {
  const { user } = useAuth();
  const search = Route.useSearch();
  const planQ = useSellerPlan(user?.id);
  // Plan subscriptions are billed through Stripe only. With Lahza as the
  // payment provider, new paid plans are paused until recurring billing is
  // wired to Lahza.
  const { data: provider } = usePaymentProvider();
  const plansPaused = provider === "lahza";
  const [busy, setBusy] = useState<SellerPlan | "portal" | null>(null);
  const current = planQ.data?.plan ?? "free";
  const hasPaidPlan = current !== "free";

  async function run(key: SellerPlan | "portal", action: () => Promise<void>) {
    setBusy(key);
    try {
      await action();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر فتح صفحة الدفع");
      setBusy(null);
    }
  }

  function cta(id: SellerPlan) {
    const variant = id === "pro" ? "hero" : "navy";
    if (!user) {
      return (
        <Link to="/auth" className="block">
          <Button variant={variant} size="lg" className="w-full">{id === "free" ? "ابدأ مجاناً" : "سجّل للاشتراك"}</Button>
        </Link>
      );
    }
    if (id === current) {
      return <Button variant="outline" size="lg" className="w-full" disabled>خطتك الحالية</Button>;
    }
    if (id === "free" || hasPaidPlan) {
      // Downgrades, plan switches and cancellation go through Stripe's portal.
      return (
        <Button variant="outline" size="lg" className="w-full" disabled={busy !== null || !planQ.data?.manageable} onClick={() => run("portal", openBillingPortal)}>
          {busy === "portal" ? "جارٍ الفتح…" : "إدارة الاشتراك"}
        </Button>
      );
    }
    if (plansPaused) {
      return <Button variant="outline" size="lg" className="w-full" disabled>قريباً</Button>;
    }
    return (
      <Button variant={variant} size="lg" className="w-full" disabled={busy !== null || planQ.isPending} onClick={() => run(id, () => startPlanCheckout(id))}>
        {busy === id ? "جارٍ التحويل…" : "اشترك الآن"}
      </Button>
    );
  }

  return (
    <PageShell>
      <PageHero title="خطط البائعين" subtitle="ادفع عمولة أقل وانشر خدمات أكثر مع الخطط المدفوعة. التصفّح والشراء مجانيان دائماً." />
      <section className="container mx-auto max-w-6xl px-4 py-14 lg:px-6">
        {search.subscribed && (
          <div role="status" className="mb-8 rounded-2xl border border-success/30 bg-success/5 p-4 text-center text-sm font-bold text-success">
            تم الدفع بنجاح. سيتم تفعيل خطتك خلال لحظات، حدّث الصفحة إن لم تظهر بعد.
          </div>
        )}
        {hasPaidPlan && planQ.data?.cancel_at_period_end && planQ.data.current_period_end && (
          <div className="mb-8 rounded-2xl border border-border bg-muted/50 p-4 text-center text-sm">
            ستنتهي خطة {PLANS[current].name} في {new Date(planQ.data.current_period_end).toLocaleDateString("ar")} ويعود حسابك إلى الخطة المجانية.
          </div>
        )}
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className={`relative rounded-2xl border-2 bg-card p-8 shadow-soft ${p.highlight ? "border-accent md:scale-105" : "border-border"}`}>
              {p.tag && <span className="absolute -top-3 right-1/2 translate-x-1/2 rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground">{p.tag}</span>}
              <h3 className="text-xl font-extrabold text-primary">{PLANS[p.id].name}</h3>
              <div className="my-5 flex items-baseline gap-1">
                <span className="text-5xl font-extrabold text-primary">${p.price}</span>
                <span className="text-muted-foreground">/شهرياً</span>
              </div>
              <ul className="mb-6 space-y-3">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {f}
                  </li>
                ))}
              </ul>
              {cta(p.id)}
            </div>
          ))}
        </div>
        <p className="mt-10 text-center text-xs text-muted-foreground">
          تُطبَّق نسبة العمولة المعروضة على الطلبات الجديدة فقط؛ الطلبات القائمة تحتفظ بالنسبة السارية وقت الدفع. يمكنك الإلغاء في أي وقت وتبقى الخطة فعّالة حتى نهاية الفترة المدفوعة.
        </p>
      </section>
    </PageShell>
  );
}
