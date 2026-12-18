import { Link } from "@tanstack/react-router";
import { Menu, ShoppingBag, Sparkles, LayoutDashboard } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { buildCategoryTree, STORE_NAME, useCart, useStoreCategories } from "@/lib/store";

export function StoreHeader() {
  const [open, setOpen] = useState(false);
  const { count } = useCart();
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const { data: allCategories = [] } = useStoreCategories();
  const topCategories = useMemo(() => buildCategoryTree(allCategories), [allCategories]);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      return;
    }
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle()
      .then(({ data }) => setIsAdmin(Boolean(data)));
  }, [user]);

  const links = [
    { to: "/", label: "الرئيسية" },
    { to: "/categories", label: "التصنيفات" },
    { to: "/track", label: "تتبع طلبك" },
    { to: "/shipping", label: "الشحن والتوصيل" },
    { to: "/returns", label: "الاسترجاع" },
    { to: "/contact", label: "تواصل معنا" },
  ] as const;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/90 backdrop-blur-md">
      <div className="bg-primary py-1.5 text-center text-xs font-bold text-primary-foreground">
        الدفع عند الاستلام · توصيل لكل مدن السعودية والإمارات
      </div>
      <div className="container mx-auto flex h-16 items-center gap-4 px-4 lg:px-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-accent shadow-glow">
            <Sparkles className="h-5 w-5 text-accent-foreground" />
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-primary">{STORE_NAME}</span>
        </Link>

        <nav className="hidden items-center gap-1 text-sm font-medium md:flex">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="whitespace-nowrap rounded-md px-2.5 py-2 text-foreground/80 hover:text-foreground"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="mr-auto flex items-center gap-2">
          {isAdmin && (
            <Link
              to="/admin/store"
              className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs font-bold text-accent"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">لوحة المتجر</span>
            </Link>
          )}
          <Link
            to="/cart"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted/70"
            aria-label="السلة"
          >
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -top-1 -left-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground">
                {count}
              </span>
            )}
          </Link>
          <button
            onClick={() => setOpen(!open)}
            className="rounded-md p-2 md:hidden"
            aria-label="القائمة"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      {topCategories.length > 0 && (
        <nav aria-label="التصنيفات" className="border-t border-border/60 bg-card/60">
          <div className="container mx-auto flex gap-1 overflow-x-auto px-4 py-1.5 text-sm lg:px-6 [scrollbar-width:none]">
            {topCategories.map((c) => (
              <Link
                key={c.id}
                to="/categories/$category"
                params={{ category: c.slug }}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-foreground/80 hover:bg-muted hover:text-foreground"
                activeProps={{ className: "bg-accent-soft font-bold text-accent" }}
              >
                {c.icon && (
                  <span className="ml-1" aria-hidden="true">
                    {c.icon}
                  </span>
                )}
                {c.name}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {open && (
        <div className="border-t border-border bg-card px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-2 text-foreground/80 hover:bg-muted"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
