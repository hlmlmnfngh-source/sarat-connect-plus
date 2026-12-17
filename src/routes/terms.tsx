import { createFileRoute } from "@tanstack/react-router";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: `الشروط والأحكام — ${STORE_NAME}` }] }),
  component: TermsPage,
});

function TermsPage() {
  const sections = [
    {
      t: "الطلب",
      d: "بإرسال الطلب أنت توافق على شراء المنتج بالسعر الظاهر وقت الطلب، شامل رسوم التوصيل. الطلب ما بيكون نهائي إلا بعد ما نأكده معك بالهاتف أو واتساب.",
    },
    {
      t: "الأسعار",
      d: "الأسعار بالريال السعودي للسعودية وبالدرهم الإماراتي للإمارات. ممكن تتغير الأسعار بأي وقت، بس الطلب المؤكد بيضل بسعره.",
    },
    {
      t: "الدفع",
      d: "الدفع نقداً عند الاستلام للمندوب. رفض استلام طلب مؤكد بدون سبب ممكن يمنع قبول طلباتك الجاية.",
    },
    {
      t: "التوصيل",
      d: "مدة التوصيل المكتوبة تقديرية، وممكن تتأخر لأسباب خارجة عن إرادتنا مثل ضغط شركات الشحن أو العطل الرسمية.",
    },
    { t: "الاسترجاع", d: "الاسترجاع والاستبدال حسب سياسة الاسترجاع المنشورة بالمتجر." },
    {
      t: "المنتجات",
      d: "نحاول نعرض صور ومواصفات دقيقة، وممكن يختلف اللون أو الشكل شوي حسب الشاشة أو دفعة التصنيع.",
    },
    { t: "التواصل", d: "لأي سؤال عن هالشروط تواصل معنا من صفحة تواصل معنا." },
  ];
  return (
    <PageShell>
      <PageHero title="الشروط والأحكام" />
      <section className="container mx-auto max-w-3xl space-y-4 px-4 py-12 lg:px-6">
        {sections.map((s) => (
          <div key={s.t} className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">{s.t}</h2>
            <p className="mt-2 leading-7 text-foreground/80">{s.d}</p>
          </div>
        ))}
      </section>
    </PageShell>
  );
}
