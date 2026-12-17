import { createFileRoute, Link } from "@tanstack/react-router";
import { Banknote, PackageCheck, Truck } from "lucide-react";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: `من نحن — ${STORE_NAME}` }] }),
  component: AboutPage,
});

function AboutPage() {
  const points = [
    { I: PackageCheck, t: "منتجات مختارة", d: "نختار منتجات عملية ونفحصها قبل ما نعرضها بالمتجر." },
    {
      I: Truck,
      t: "توصيل لباب بيتك",
      d: "نوصل لكل مدن السعودية والإمارات عن طريق شركات شحن محلية.",
    },
    { I: Banknote, t: "ادفع لما يوصلك", d: "ما في دفع أونلاين. بتدفع نقداً للمندوب عند الاستلام." },
  ];
  return (
    <PageShell>
      <PageHero
        title={`من نحن`}
        subtitle={`${STORE_NAME} متجر أونلاين بيوصلك منتجات مختارة بسعر مناسب، والدفع عند الاستلام.`}
      />
      <section className="container mx-auto grid max-w-5xl gap-5 px-4 py-12 md:grid-cols-3 lg:px-6">
        {points.map(({ I, t, d }) => (
          <div key={t} className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <I className="h-5 w-5" />
            </div>
            <h2 className="font-bold">{t}</h2>
            <p className="mt-2 text-sm leading-7 text-foreground/80">{d}</p>
          </div>
        ))}
      </section>
      <div className="pb-12 text-center">
        <Link
          to="/"
          className="inline-flex rounded-xl bg-accent px-7 py-3 text-sm font-bold text-accent-foreground hover:opacity-90"
        >
          تسوّق المنتجات
        </Link>
      </div>
    </PageShell>
  );
}
