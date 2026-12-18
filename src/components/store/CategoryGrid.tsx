import { Link } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";
import type { StoreCategory } from "@/lib/store";

/** Tiles linking to category pages, like the category row of a typical store. */
export function CategoryGrid({ categories }: { categories: StoreCategory[] }) {
  if (!categories.length) return null;
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-9">
      {categories.map((c) => (
        <Link
          key={c.id}
          to="/categories/$category"
          params={{ category: c.slug }}
          className="group flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 text-center shadow-soft transition hover:-translate-y-0.5 hover:border-accent"
        >
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-2xl">
            {c.image_url ? (
              <img src={c.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
            ) : c.icon ? (
              <span aria-hidden="true">{c.icon}</span>
            ) : (
              <LayoutGrid className="h-6 w-6 text-accent" />
            )}
          </div>
          <span className="line-clamp-2 text-xs font-bold leading-5 text-foreground">{c.name}</span>
        </Link>
      ))}
    </div>
  );
}
