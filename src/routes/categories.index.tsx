import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { buildCategoryTree, STORE_NAME, useStoreCategories } from "@/lib/store";

export const Route = createFileRoute("/categories/")({
  head: () => ({ meta: [{ title: `كل التصنيفات — ${STORE_NAME}` }] }),
  component: AllCategories,
});

function AllCategories() {
  const { data: all = [], isLoading } = useStoreCategories();
  const tree = useMemo(() => buildCategoryTree(all), [all]);

  return (
    <PageShell>
      <PageHero title="كل التصنيفات" />
      <section className="container mx-auto grid gap-4 px-4 py-10 sm:grid-cols-2 lg:grid-cols-3 lg:px-6">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-muted" />
            ))
          : tree.map((c) => (
              <div key={c.id} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
                <Link
                  to="/categories/$category"
                  params={{ category: c.slug }}
                  className="flex items-center gap-3 text-lg font-extrabold hover:text-accent"
                >
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-xl"
                    aria-hidden="true"
                  >
                    {c.icon ?? "🛍️"}
                  </span>
                  {c.name}
                </Link>
                {c.children.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {c.children.map((s) => (
                      <li key={s.id}>
                        <Link
                          to="/categories/$category"
                          params={{ category: s.slug }}
                          className="inline-block rounded-full border border-border px-3 py-1 text-sm text-foreground/80 hover:border-accent hover:text-accent"
                        >
                          {s.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
      </section>
    </PageShell>
  );
}
