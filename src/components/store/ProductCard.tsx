import { Link } from "@tanstack/react-router";
import { ImageOff } from "lucide-react";
import { discountPercent, formatPrice, type PublicStoreProduct } from "@/lib/store";

export function ProductCard({ product }: { product: PublicStoreProduct }) {
  const off = discountPercent(product);
  const image = product.images?.[0];
  return (
    <Link
      to="/products/$slug"
      params={{ slug: product.slug }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft transition hover:-translate-y-0.5 hover:shadow-elevated"
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        {product.video_url ? (
          <video
            src={product.video_url}
            poster={image}
            muted
            loop
            autoPlay
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
        ) : image ? (
          <img
            src={image}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <ImageOff className="h-8 w-8" />
          </div>
        )}
        {off > 0 && (
          <span className="absolute top-2 right-2 rounded-full bg-destructive px-2.5 py-1 text-xs font-bold text-destructive-foreground">
            خصم {off}%
          </span>
        )}
        {product.stock <= 0 && (
          <span className="absolute inset-x-0 bottom-0 bg-foreground/70 py-1.5 text-center text-xs font-bold text-background">
            نفدت الكمية
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h3 className="line-clamp-2 text-sm font-bold text-foreground">{product.name}</h3>
        <div className="mt-auto flex items-baseline gap-2">
          <span className="text-base font-extrabold text-primary">
            {formatPrice(product.price)}
          </span>
          {off > 0 && (
            <span className="text-xs text-muted-foreground line-through">
              {formatPrice(product.compare_at_price)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
