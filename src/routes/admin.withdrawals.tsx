import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Banknote, CheckCircle2, Copy, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Payout = {
  account_holder: string;
  bank_name: string;
  account_number: string;
  phone: string | null;
  notes: string | null;
};

type Request = {
  id: string;
  user_id: string;
  amount: number;
  status: "pending" | "approved" | "paid" | "rejected";
  notes: string | null;
  created_at: string;
  processed_at: string | null;
  profile: { username: string | null; full_name: string | null } | null;
  payout: Payout | null;
};

type Filter = "pending" | "paid" | "rejected" | "all";

const FILTERS: [Filter, string][] = [
  ["pending", "بانتظار التحويل"],
  ["paid", "محوّلة"],
  ["rejected", "مرفوضة"],
  ["all", "الكل"],
];

const STATUS_LABEL: Record<Request["status"], string> = {
  pending: "بانتظار التحويل",
  approved: "بانتظار التحويل",
  paid: "محوّل",
  rejected: "مرفوض",
};

export const Route = createFileRoute("/admin/withdrawals")({
  head: () => ({
    meta: [{ title: "طلبات السحب — سرعات" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminWithdrawalsPage,
});

function AdminWithdrawalsPage() {
  const { user, loading } = useAuth();
  const [filter, setFilter] = useState<Filter>("pending");
  const [items, setItems] = useState<Request[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke("admin-withdrawals", {
      body: { action: "list", status: filter },
    });
    if (error) {
      setDenied(true);
      return;
    }
    setItems((data?.requests ?? []) as Request[]);
  }, [filter]);

  useEffect(() => {
    if (!loading && user) void load();
  }, [loading, user, load]);

  const act = async (id: string, action: "mark_paid" | "reject") => {
    setBusy(id + action);
    const { error } = await supabase.functions.invoke("admin-withdrawals", {
      body: { action, id, note: notes[id] ?? "" },
    });
    setBusy(null);
    if (error) {
      toast.error("تعذّر حفظ القرار، جرّب مرة ثانية");
      return;
    }
    toast.success(
      action === "mark_paid"
        ? "تم تسجيل التحويل وإشعار البائع"
        : "تم رفض الطلب وإرجاع المبلغ للبائع",
    );
    await load();
  };

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => toast.success("تم النسخ"));
  };

  if (denied) {
    return (
      <PageShell>
        <div className="container mx-auto px-4 py-20 text-center text-destructive">
          لا تملك صلاحية الوصول إلى طلبات السحب.
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHero
        title="طلبات السحب"
        subtitle="حوّل المبلغ للبائع من حساب المنصة، وبعدها سجّل التحويل هنا ليصله إشعار."
      />
      <section className="container mx-auto max-w-5xl space-y-5 px-4 py-10 lg:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? "hero" : "outline"}
              onClick={() => setFilter(key)}
            >
              {label}
            </Button>
          ))}
          <Link to="/admin/verification" className="ms-auto text-sm font-bold text-accent">
            مراجعة الهوية
          </Link>
        </div>

        {items === null ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
            جارٍ التحميل...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
            <Banknote className="mx-auto mb-3 h-8 w-8" />
            لا توجد طلبات هنا.
          </div>
        ) : (
          items.map((item) => {
            const open = item.status === "pending" || item.status === "approved";
            return (
              <article key={item.id} className="rounded-2xl border border-border bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-extrabold text-primary">
                      {item.profile?.full_name || item.profile?.username || "بائع"}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {STATUS_LABEL[item.status]} · طُلب:{" "}
                      {new Date(item.created_at).toLocaleString("ar")}
                      {item.processed_at
                        ? ` · عولج: ${new Date(item.processed_at).toLocaleString("ar")}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-2xl font-extrabold text-primary" dir="ltr">
                    ${Number(item.amount).toFixed(2)}
                  </div>
                </div>

                {item.payout ? (
                  <dl className="mt-4 grid gap-2 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">صاحب الحساب</dt>
                      <dd className="font-bold">{item.payout.account_holder}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">البنك</dt>
                      <dd className="font-bold">{item.payout.bank_name}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">رقم الحساب أو الآيبان</dt>
                      <dd className="flex items-center gap-2 font-bold" dir="ltr">
                        {item.payout.account_number}
                        <button
                          type="button"
                          aria-label="نسخ"
                          onClick={() => copy(item.payout!.account_number)}
                        >
                          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                      </dd>
                    </div>
                    {item.payout.phone && (
                      <div>
                        <dt className="text-xs text-muted-foreground">الجوال</dt>
                        <dd className="font-bold" dir="ltr">
                          {item.payout.phone}
                        </dd>
                      </div>
                    )}
                    {item.payout.notes && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">ملاحظات البائع</dt>
                        <dd>{item.payout.notes}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="mt-4 rounded-xl bg-destructive/5 p-4 text-sm text-destructive">
                    البائع ما أضاف بيانات حساب بنكي. ارفض الطلب واطلب منه يضيفها.
                  </p>
                )}

                {item.notes && !open && (
                  <p className="mt-3 text-xs text-muted-foreground">ملاحظة: {item.notes}</p>
                )}

                {open && (
                  <>
                    <Textarea
                      className="mt-4"
                      placeholder="رقم الحوالة أو سبب الرفض (اختياري)"
                      value={notes[item.id] ?? ""}
                      onChange={(e) => setNotes((n) => ({ ...n, [item.id]: e.target.value }))}
                    />
                    <div className="mt-4 flex gap-2">
                      <Button
                        variant="hero"
                        disabled={!!busy || !item.payout}
                        onClick={() => void act(item.id, "mark_paid")}
                      >
                        <CheckCircle2 className="h-4 w-4" /> حوّلت المبلغ
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={!!busy}
                        onClick={() => void act(item.id, "reject")}
                      >
                        <XCircle className="h-4 w-4" /> رفض وإرجاع المبلغ
                      </Button>
                    </div>
                  </>
                )}
              </article>
            );
          })
        )}
      </section>
    </PageShell>
  );
}
