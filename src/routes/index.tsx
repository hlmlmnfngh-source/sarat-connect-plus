import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Banknote, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { ProductCard } from "@/components/store/ProductCard";
import { supabase } from "@/integrations/supabase/client";
import { PUBLIC_PRODUCT_COLUMNS, STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { category?: string } =>
    typeof s.category === "string" && s.category ? { category: s.category } : {},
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
  const { category = null } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const setCategory = (c: string | null) =>
    navigate({ search: c ? { category: c } : {}, replace: true, resetScroll: false });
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

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))),
    [products],
  );
  const shown = category ? products.filter((p) => p.category === category) : products;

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

      <section id="products" className="container mx-auto px-4 py-10 lg:px-6">
        {categories.length > 1 && (
          <div className="mb-6 flex flex-wrap gap-2">
            <CategoryChip active={!category} onClick={() => setCategory(null)} label="الكل" />
            {categories.map((c) => (
              <CategoryChip
                key={c}
                active={category === c}
                onClick={() => setCategory(c)}
                label={c}
              />
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        ) : error ? (
          <p className="py-16 text-center text-muted-foreground">
            تعذّر تحميل المنتجات، حدّث الصفحة.
          </p>
        ) : shown.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">
            لا توجد منتجات حالياً، تابعنا قريباً.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {shown.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </PageShell>
  );
}

function CategoryChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={
        active
          ? "rounded-full bg-primary px-4 py-1.5 text-sm font-bold text-primary-foreground"
          : "rounded-full border border-border px-4 py-1.5 text-sm font-medium text-foreground/80 hover:bg-muted"
      }
    >
      {label}
    </button>
  );
}
