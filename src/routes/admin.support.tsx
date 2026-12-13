import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Inbox } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageShell, PageHero } from "@/components/site/PageShell";
import {
  SUPPORT_STATUS,
  categoryLabel,
  formatDate,
  useIsStaff,
  type SupportStatus,
} from "@/lib/support";

export const Route = createFileRoute("/admin/support")({
  head: () => ({
    meta: [{ title: "تذاكر الدعم — سرعات" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminSupportPage,
});

const FILTERS: { value: SupportStatus | "all"; label: string }[] = [
  { value: "open", label: "بانتظار الرد" },
  { value: "answered", label: "تم الرد" },
  { value: "closed", label: "مغلقة" },
  { value: "all", label: "الكل" },
];

function AdminSupportPage() {
  const { user, loading } = useAuth();
  const { isStaff, checked } = useIsStaff(user?.id);
  const [filter, setFilter] = useState<SupportStatus | "all">("open");

  const { data: tickets, isLoading } = useQuery({
    queryKey: ["admin-support-tickets", filter],
    enabled: !!user && isStaff,
    queryFn: async () => {
      let q = supabase
        .from("support_tickets")
        .select(
          "id,subject,category,status,last_reply_at,profiles!support_tickets_user_id_fkey(full_name,username)",
        )
        .order("last_reply_at", { ascending: filter === "open" });
      if (filter !== "all") q = q.eq("status", filter);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  if (!loading && checked && !isStaff) {
    return (
      <PageShell>
        <div className="container mx-auto px-4 py-20 text-center text-destructive">
          لا تملك صلاحية الوصول إلى تذاكر الدعم.
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHero
        title="تذاكر الدعم"
        subtitle="رد على المستخدمين وتابع حالة كل تذكرة. الأقدم انتظاراً يظهر أولاً."
      />
      <section className="container mx-auto max-w-4xl space-y-5 px-4 py-10 lg:px-6">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`rounded-full border px-4 py-1.5 text-sm font-bold transition ${filter === f.value ? "border-accent bg-accent text-accent-foreground" : "border-border bg-card text-foreground/80 hover:border-accent"}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
            جارٍ التحميل...
          </div>
        ) : !tickets || tickets.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
            <Inbox className="mx-auto mb-3 h-8 w-8" />
            لا توجد تذاكر هنا.
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => {
              const st = SUPPORT_STATUS[t.status as SupportStatus] ?? SUPPORT_STATUS.open;
              const owner = t.profiles as {
                full_name: string | null;
                username: string | null;
              } | null;
              return (
                <Link
                  key={t.id}
                  to="/support/$id"
                  params={{ id: t.id }}
                  className="block rounded-xl border border-border bg-card p-4 transition hover:border-accent"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-primary">{t.subject}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {owner?.full_name || owner?.username || "مستخدم"} ·{" "}
                        {categoryLabel(t.category)} · {formatDate(t.last_reply_at)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${st.cls}`}
                    >
                      {st.label}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </PageShell>
  );
}
