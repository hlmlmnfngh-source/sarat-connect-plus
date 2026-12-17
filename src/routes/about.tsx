import { createFileRoute } from "@tanstack/react-router";
import { Banknote, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: `من نحن — ${STORE_NAME}` },
      {
        name: "description",
        content: `${STORE_NAME} متجر إلكتروني بالدفع عند الاستلام في السعودية والإمارات.`,
      },
    ],
  }),
  component: AboutPage,
});

const points = [
  { I: Banknote, t: "الدفع عند الاستلام", d: "ما بتدفع إشي قبل ما يوصلك الطلب وتشوفه." },
  { I: Truck, t: "توصيل لباب البيت", d: "نوصل لكل مدن السعودية والإمارات." },
  { I: PackageCheck, t: "منتجات مختارة", d: "نختار المنتجات ونفحصها قبل الشحن." },
  { I: RotateCcw, t: "استرجاع واضح", d: "تقدر ترجع أو تستبدل حسب سياسة الاسترجاع." },
];

function AboutPage() {
  return (
    <PageShell>
      <PageHero title="من نحن" subtitle={`${STORE_NAME} متجر إلكتروني بالدفع عند الاستلام`} />
      <section className="container mx-auto max-w-4xl px-4 py-12 lg:px-6">
        <p className="mx-auto max-w-2xl text-center leading-8 text-foreground/80">
          هدفنا نخلي التسوق أونلاين سهل ومضمون: تختار المنتج، تكتب عنوانك، ونتواصل معك نأكد الطلب
          ونوصله لباب بيتك، وتدفع لما تستلم.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {points.map(({ I, t, d }) => (
            <div key={t} className="flex gap-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <I className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold">{t}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </PageShell>
  );
}
