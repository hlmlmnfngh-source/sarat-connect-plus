import { ProductCard } from "@/components/store/ProductCard";
import type { PublicStoreProduct } from "@/lib/store";

export function ProductGrid({
  products,
  isLoading,
  error,
  emptyText = "لا توجد منتجات حالياً، تابعنا قريباً.",
}: {
  products: PublicStoreProduct[];
  isLoading: boolean;
  error: unknown;
  emptyText?: string;
}) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <p className="py-16 text-center text-muted-foreground">تعذّر تحميل المنتجات، حدّث الصفحة.</p>
    );
  }
  if (!products.length) {
    return <p className="py-16 text-center text-muted-foreground">{emptyText}</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
