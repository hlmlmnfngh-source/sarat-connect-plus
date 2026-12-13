import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, LifeBuoy } from "lucide-react";
import { PageShell, PageHero } from "@/components/site/PageShell";

export const Route = createFileRoute("/help")({
  head: () => ({ meta: [{ title: "مركز المساعدة — سرعات" }, { name: "description", content: "الأسئلة الشائعة ومساعدة استخدام منصة سرعات." }] }),
  component: HelpPage,
});

const faqs = [
  { q: "كيف أبدأ كبائع على سرعات؟", a: "سجّل حساباً جديداً، اختر دور البائع، أكمل ملفك الشخصي، ثم أضف أول خدمة لك من لوحة تحكم البائع." },
  { q: "كيف يتم الدفع؟", a: "تتم المدفوعات عبر Stripe. تخصم المنصة عمولة بحسب خطة البائع (20% أو 15% أو 10%)، ويستلم البائع نصيبه مباشرة عبر Stripe بعد خصم العمولة، دون احتجاز المبلغ لدى المنصة." },
  { q: "ما نسبة عمولة المنصة؟", a: "تعتمد على خطة البائع: 20% في الخطة المجانية، و15% في خطة المحترف، و10% في خطة الأعمال. تُحدَّد النسبة وقت الدفع وتُخصم تلقائياً." },
  { q: "هل يمكنني استرجاع أموالي؟", a: "نعم، إذا لم يلتزم البائع بالمواصفات يمكن فتح نزاع خلال 3 أيام من التسليم لاسترجاع المبلغ." },
  { q: "كيف أطلب خدمة؟", a: "تصفّح الخدمات، اختر الباقة المناسبة، أكمل الدفع، ثم تابع تقدم الطلب من لوحة تحكم المشتري." },
  { q: "متى أستلم أرباحي؟", a: "تُحرّر الأرباح تلقائياً بعد قبول المشتري للعمل، ويمكن سحبها إلى حسابك البنكي أو محفظتك." },
];

function HelpPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <PageShell>
      <PageHero title="مركز المساعدة" subtitle="إجابات لأكثر الأسئلة شيوعاً حول منصة سرعات" />
      <section className="container mx-auto max-w-3xl px-4 py-14 lg:px-6">
        <div className="space-y-3">
          {faqs.map((f, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-right font-bold text-primary">
                <span>{f.q}</span>
                <ChevronDown className={`h-5 w-5 transition ${open === i ? "rotate-180" : ""}`} />
              </button>
              {open === i && <div className="border-t border-border px-5 py-4 text-sm leading-relaxed text-muted-foreground">{f.a}</div>}
            </div>
          ))}
        </div>
        <Link
          to="/support"
          className="mt-8 flex items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/5 p-5 text-center font-bold text-primary transition hover:border-accent"
        >
          <LifeBuoy className="h-5 w-5 text-accent" />
          لم تجد إجابتك؟ افتح تذكرة دعم فني
        </Link>
      </section>
    </PageShell>
  );
}