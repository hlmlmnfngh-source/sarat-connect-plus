import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Banknote, ImageOff, Minus, Plus, ShoppingBag, Truck } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  cart,
  discountPercent,
  formatPrice,
  PUBLIC_PRODUCT_COLUMNS,
  STORE_NAME,
  trackEvent,
} from "@/lib/store";

export const Route = createFileRoute("/products/$slug")({
  head: () => ({ meta: [{ title: `منتج — ${STORE_NAME}` }] }),
  component: ProductPage,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const [qty, setQty] = useState(1);
  const [active, setActive] = useState(0);

  const { data: product, isLoading } = useQuery({
    queryKey: ["store-product", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_products")
        .select(PUBLIC_PRODUCT_COLUMNS)
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) {
    return (
      <PageShell>
        <div className="container mx-auto grid gap-8 px-4 py-10 md:grid-cols-2 lg:px-6">
          <div className="aspect-square animate-pulse rounded-2xl bg-muted" />
          <div className="space-y-4">
            <div className="h-8 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-6 w-1/3 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </PageShell>
    );
  }

  if (!product) {
    return (
      <PageShell>
        <div className="container mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-bold">المنتج غير متوفر</h1>
          <Link to="/" className="mt-4 inline-block font-bold text-accent">
            العودة للمتجر
          </Link>
        </div>
      </PageShell>
    );
  }

  const off = discountPercent(product);
  const images = product.images ?? [];
  const soldOut = product.stock <= 0;

  const addToCart = (goCheckout: boolean) => {
    cart.add(product, qty);
    trackEvent("AddToCart", { value: Number(product.price) * qty, currency: "SAR" });
    if (goCheckout) {
      navigate({ to: "/cart" });
    } else {
      toast.success("انضاف المنتج للسلة");
    }
  };

  return (
    <PageShell>
      <div className="container mx-auto grid gap-8 px-4 py-8 md:grid-cols-2 lg:px-6 lg:py-12">
        <div>
          <div className="aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
            {product.video_url ? (
              <video
                src={product.video_url}
                poster={images[0]}
                controls
                muted
                loop
                autoPlay
                playsInline
                className="h-full w-full bg-black object-cover"
              />
            ) : images[active] ? (
              <img src={images[active]} alt={product.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                <ImageOff className="h-10 w-10" />
              </div>
            )}
          </div>
          {!product.video_url && images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {images.map((src, i) => (
                <button
                  key={src}
                  onClick={() => setActive(i)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${i === active ? "border-accent" : "border-transparent"}`}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-extrabold text-foreground md:text-3xl">{product.name}</h1>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-primary">
              {formatPrice(product.price)}
            </span>
            {off > 0 && (
              <>
                <span className="text-lg text-muted-foreground line-through">
                  {formatPrice(product.compare_at_price)}
                </span>
                <span className="rounded-full bg-destructive px-2.5 py-1 text-xs font-bold text-destructive-foreground">
                  خصم {off}%
                </span>
              </>
            )}
          </div>

          <div className="mt-6 space-y-2 rounded-2xl border border-border bg-card p-4 text-sm">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-accent" /> الدفع نقداً عند الاستلام
            </div>
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-accent" />
              {Number(product.shipping_fee) > 0
                ? `التوصيل ${formatPrice(product.shipping_fee)} · من يوم لـ 3 أيام عمل`
                : "توصيل مجاني · من يوم لـ 3 أيام عمل"}
            </div>
          </div>

          {!soldOut && (
            <div className="mt-6 flex items-center gap-3">
              <span className="text-sm font-bold">الكمية</span>
              <div className="flex items-center rounded-xl border border-border">
                <button
                  onClick={() => setQty((q) => Math.min(10, q + 1, product.stock))}
                  className="p-2.5"
                  aria-label="زيادة"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center font-bold">{qty}</span>
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-2.5"
                  aria-label="تقليل"
                >
                  <Minus className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              variant="hero"
              size="lg"
              className="flex-1"
              disabled={soldOut}
              onClick={() => addToCart(true)}
            >
              {soldOut ? "نفدت الكمية" : "اطلب الآن — الدفع عند الاستلام"}
            </Button>
            {!soldOut && (
              <Button variant="outline" size="lg" onClick={() => addToCart(false)}>
                <ShoppingBag className="h-4 w-4" />
                أضف للسلة
              </Button>
            )}
          </div>

          {product.description && (
            <div className="mt-8">
              <h2 className="mb-3 text-lg font-bold">تفاصيل المنتج</h2>
              <p className="whitespace-pre-line leading-8 text-foreground/80">
                {product.description}
              </p>
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
