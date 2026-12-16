import { createFileRoute } from "@tanstack/react-router";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/returns")({
  head: () => ({ meta: [{ title: `سياسة الاسترجاع — ${STORE_NAME}` }] }),
  component: ReturnsPage,
});

function ReturnsPage() {
  const items = [
    "تقدر تطلب استرجاع أو استبدال خلال 7 أيام من استلام الطلب.",
    "لازم يكون المنتج بحالته الأصلية وبتغليفه، وما يكون مستخدم.",
    "إذا وصلك المنتج تالف أو غلط، تواصل معنا خلال 48 ساعة مع صورة للمنتج، ونستبدله بدون رسوم.",
    "في الحالات الثانية، رسوم توصيل الإرجاع على العميل.",
    "بنرجع المبلغ خلال 7 أيام عمل من استلامنا للمنتج المرتجع.",
    "منتجات العناية الشخصية المفتوحة ما بتنرجع لأسباب صحية.",
  ];
  return (
    <PageShell>
      <PageHero title="سياسة الاسترجاع والاستبدال" />
      <section className="container mx-auto max-w-3xl px-4 py-12 lg:px-6">
        <ul className="space-y-3">
          {items.map((t) => (
            <li key={t} className="rounded-2xl border border-border bg-card p-4 leading-7">
              {t}
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
