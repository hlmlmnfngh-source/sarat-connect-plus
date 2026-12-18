import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Banknote, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { CategoryGrid } from "@/components/store/CategoryGrid";
import { ProductGrid } from "@/components/store/ProductGrid";
import { supabase } from "@/integrations/supabase/client";
import {
  buildCategoryTree,
  PUBLIC_PRODUCT_COLUMNS,
  STORE_NAME,
  useStoreCategories,
} from "@/lib/store";

export const Route = createFileRoute("/")({
  // Old links (/?category=...) now open the category page.
  validateSearch: (s: Record<string, unknown>): { category?: string } =>
    typeof s.category === "string" && s.category ? { category: s.category } : {},
  beforeLoad: ({ search }) => {
    if (search.category)
      throw redirect({ to: "/categories/$category", params: { category: search.category } });
  },
  head: () => ({
    meta: [
      { title: `${STORE_NAME} — تسوق بالدفع عند الاستلام` },
      {
        name: "description",
        content: "منتجات مختارة بتوصيل سريع لكل مدن السعودية والإمارات، والدفع نقداً عند الاستلام.",
      },
      { property: "og:title", content: `${STORE_NAME} — تسوق بالدفع عند الاستلام` },
    ],
  }),
  component: StoreHome,
});

function StoreHome() {
  const { data: allCategories = [] } = useStoreCategories();
  const topCategories = useMemo(() => buildCategoryTree(allCategories), [allCategories]);
  const {
    data: products = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["store-products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_products")
        .select(PUBLIC_PRODUCT_COLUMNS)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const perks = [
    { I: Banknote, t: "الدفع عند الاستلام", d: "ادفع نقداً لما يوصلك الطلب" },
    { I: Truck, t: "توصيل سريع", d: "من يوم لـ 3 أيام عمل" },
    { I: RotateCcw, t: "استرجاع سهل", d: "حسب سياسة الاسترجاع" },
    { I: PackageCheck, t: "منتجات مضمونة", d: "نفحص المنتج قبل الشحن" },
  ];

  return (
    <PageShell>
      <section className="bg-gradient-to-br from-primary to-primary/90 text-primary-foreground">
        <div className="container mx-auto px-4 py-12 text-center lg:px-6 lg:py-16">
          <h1 className="text-3xl font-extrabold md:text-5xl">اطلب الآن وادفع عند الاستلام</h1>
          <p className="mx-auto mt-4 max-w-xl text-primary-foreground/80">
            منتجات مختارة بعناية بتوصيل لباب بيتك في السعودية والإمارات.
          </p>
          <a
            href="#products"
            className="mt-7 inline-flex rounded-xl bg-accent px-7 py-3 text-sm font-bold text-accent-foreground shadow-glow hover:opacity-90"
          >
            تسوّق المنتجات
          </a>
        </div>
      </section>

      <section className="border-b border-border bg-card">
        <div className="container mx-auto grid grid-cols-2 gap-4 px-4 py-6 md:grid-cols-4 lg:px-6">
          {perks.map(({ I, t, d }) => (
            <div key={t} className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <I className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold">{t}</div>
                <div className="text-xs text-muted-foreground">{d}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {topCategories.length > 0 && (
        <section className="container mx-auto px-4 pt-10 lg:px-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-xl font-extrabold">تسوّق حسب التصنيف</h2>
            <Link to="/categories" className="text-sm font-bold text-accent">
              كل التصنيفات
            </Link>
          </div>
          <CategoryGrid categories={topCategories} />
        </section>
      )}

      <section id="products" className="container mx-auto px-4 py-10 lg:px-6">
        <h2 className="mb-4 text-xl font-extrabold">كل المنتجات</h2>
        <ProductGrid products={products} isLoading={isLoading} error={error} />
      </section>
    </PageShell>
  );
}
