import { createFileRoute } from "@tanstack/react-router";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/shipping")({
  head: () => ({ meta: [{ title: `الشحن والتوصيل — ${STORE_NAME}` }] }),
  component: ShippingPage,
});

function ShippingPage() {
  const items = [
    { q: "وين بتوصلوا؟", a: "نوصل لكل مدن المملكة العربية السعودية والإمارات العربية المتحدة." },
    {
      q: "كم ياخد التوصيل؟",
      a: "عادة من يوم لـ 3 أيام عمل بعد تأكيد الطلب، وممكن يزيد للمناطق البعيدة.",
    },
    {
      q: "كم رسوم التوصيل؟",
      a: "رسوم التوصيل مكتوبة بصفحة كل منتج وبتظهر بالإجمالي قبل ما تأكد الطلب.",
    },
    { q: "كيف بدفع؟", a: "الدفع نقداً عند الاستلام. ما بتدفع إشي قبل ما يوصلك الطلب." },
    {
      q: "كيف بتأكدوا الطلب؟",
      a: "بنتصل فيك أو بنراسلك على واتساب نأكد العنوان والطلب قبل الشحن.",
    },
  ];
  return (
    <PageShell>
      <PageHero title="الشحن والتوصيل" />
      <section className="container mx-auto max-w-3xl space-y-4 px-4 py-12 lg:px-6">
        {items.map((i) => (
          <div key={i.q} className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">{i.q}</h2>
            <p className="mt-2 leading-7 text-foreground/80">{i.a}</p>
          </div>
        ))}
      </section>
    </PageShell>
  );
}
