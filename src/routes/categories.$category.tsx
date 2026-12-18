import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ChevronLeft } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { ProductGrid } from "@/components/store/ProductGrid";
import { supabase } from "@/integrations/supabase/client";
import {
  categoryIdsWithChildren,
  PUBLIC_PRODUCT_COLUMNS,
  STORE_NAME,
  useStoreCategories,
} from "@/lib/store";

// One category, or a subcategory, with its products. Shareable for ads:
// /categories/electronics, /categories/headphones ...
export const Route = createFileRoute("/categories/$category")({
  head: () => ({ meta: [{ title: `التصنيفات — ${STORE_NAME}` }] }),
  component: CategoryPage,
});

function CategoryPage() {
  const { category: slug } = Route.useParams();
  const { data: all = [], isLoading: loadingCats } = useStoreCategories();

  const current = all.find((c) => c.slug === slug);
  const parent = current?.parent_id ? all.find((c) => c.id === current.parent_id) : undefined;
  const top = parent ?? current;
  const subs = useMemo(
    () =>
      top
        ? all.filter((c) => c.parent_id === top.id).sort((a, b) => a.sort_order - b.sort_order)
        : [],
    [all, top],
  );
  const ids = useMemo(
    () => (current ? categoryIdsWithChildren(all, current.id) : []),
    [all, current],
  );

  const {
    data: products = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["store-products", "category", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_products")
        .select(PUBLIC_PRODUCT_COLUMNS)
        .eq("is_active", true)
        .in("category_id", ids)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  if (!loadingCats && !current) {
    return (
      <PageShell>
        <div className="container mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-bold">التصنيف غير موجود</h1>
          <Link to="/categories" className="mt-4 inline-block font-bold text-accent">
            كل التصنيفات
          </Link>
        </div>
      </PageShell>
    );
  }

  const chip = (active: boolean) =>
    active
      ? "rounded-full bg-primary px-4 py-1.5 text-sm font-bold text-primary-foreground"
      : "rounded-full border border-border px-4 py-1.5 text-sm font-medium text-foreground/80 hover:bg-muted";

  return (
    <PageShell>
      <section className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-6 lg:px-6">
          <nav className="mb-2 flex items-center gap-1 text-xs text-muted-foreground">
            <Link to="/" className="hover:text-foreground">
              الرئيسية
            </Link>
            <ChevronLeft className="h-3 w-3" />
            <Link to="/categories" className="hover:text-foreground">
              التصنيفات
            </Link>
            {parent && (
              <>
                <ChevronLeft className="h-3 w-3" />
                <Link
                  to="/categories/$category"
                  params={{ category: parent.slug }}
                  className="hover:text-foreground"
                >
                  {parent.name}
                </Link>
              </>
            )}
          </nav>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold md:text-3xl">
            {top?.icon && <span aria-hidden="true">{top.icon}</span>}
            {current?.name ?? "..."}
          </h1>
          {subs.length > 0 && top && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/categories/$category"
                params={{ category: top.slug }}
                className={chip(current?.id === top.id)}
              >
                الكل
              </Link>
              {subs.map((s) => (
                <Link
                  key={s.id}
                  to="/categories/$category"
                  params={{ category: s.slug }}
                  className={chip(current?.id === s.id)}
                >
                  {s.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="container mx-auto px-4 py-8 lg:px-6">
        <ProductGrid
          products={products}
          isLoading={loadingCats || (ids.length > 0 && isLoading)}
          error={error}
          emptyText="ما في منتجات بهالتصنيف حالياً، تابعنا قريباً."
        />
      </section>
    </PageShell>
  );
}
