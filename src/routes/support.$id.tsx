import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Headset, Lock, Unlock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageShell } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toArabicError } from "@/lib/errors";
import {
  SUPPORT_STATUS,
  categoryLabel,
  formatDate,
  useIsStaff,
  type SupportStatus,
} from "@/lib/support";

export const Route = createFileRoute("/support/$id")({
  head: () => ({
    meta: [{ title: "تذكرة دعم — سرعات" }, { name: "robots", content: "noindex" }],
  }),
  component: TicketPage,
  errorComponent: ({ error }) => (
    <div className="p-8 text-center text-sm text-muted-foreground">
      {error instanceof Error ? error.message : "حدث خطأ غير متوقع"}
    </div>
  ),
  notFoundComponent: () => (
    <div className="p-16 text-center">
      <div className="mb-2 text-2xl font-bold">التذكرة غير موجودة</div>
      <Link to="/support" className="text-accent">
        العودة إلى الدعم الفني
      </Link>
    </div>
  ),
});

function TicketPage() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const { isStaff } = useIsStaff(user?.id);
  const queryClient = useQueryClient();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [changing, setChanging] = useState(false);

  const ticketQ = useQuery({
    queryKey: ["support-ticket", id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_tickets")
        .select(
          "id,user_id,subject,category,status,created_at,profiles!support_tickets_user_id_fkey(full_name,username)",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data;
    },
  });

  const messagesQ = useQuery({
    queryKey: ["support-messages", id],
    enabled: !!user && !!ticketQ.data,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_messages")
        .select("id,body,is_staff,author_id,created_at")
        .eq("ticket_id", id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["support-ticket", id] });
    queryClient.invalidateQueries({ queryKey: ["support-messages", id] });
    queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
    queryClient.invalidateQueries({ queryKey: ["admin-support-tickets"] });
  };

  async function send() {
    if (!user) return;
    const body = reply.trim();
    if (body.length < 1) {
      toast.error("اكتب ردك أولاً");
      return;
    }
    setSending(true);
    const { error } = await supabase
      .from("support_messages")
      .insert({ ticket_id: id, author_id: user.id, body });
    setSending(false);
    if (error) {
      toast.error(toArabicError(error, "تعذّر إرسال الرد، حاول مرة أخرى"));
      return;
    }
    setReply("");
    refresh();
  }

  async function setStatus(status: SupportStatus) {
    setChanging(true);
    const { error } = await supabase.from("support_tickets").update({ status }).eq("id", id);
    setChanging(false);
    if (error) {
      toast.error(toArabicError(error, "تعذّر تغيير حالة التذكرة"));
      return;
    }
    toast.success(status === "closed" ? "تم إغلاق التذكرة" : "تمت إعادة فتح التذكرة");
    refresh();
  }

  if (!loading && !user) {
    return (
      <PageShell>
        <div className="container mx-auto px-4 py-20 text-center">
          <p className="font-bold text-primary">سجّل الدخول لعرض التذكرة</p>
          <Link to="/auth">
            <Button variant="hero" className="mt-4">
              تسجيل الدخول
            </Button>
          </Link>
        </div>
      </PageShell>
    );
  }

  const t = ticketQ.data;
  const st = t ? (SUPPORT_STATUS[t.status as SupportStatus] ?? SUPPORT_STATUS.open) : null;
  const owner = t?.profiles as
    { full_name: string | null; username: string | null } | null | undefined;
  const closed = t?.status === "closed";
  const canReply = !!t && (!closed || isStaff);

  return (
    <PageShell>
      <section className="container mx-auto max-w-3xl px-4 py-8 lg:px-6">
        <Link
          to={isStaff ? "/admin/support" : "/support"}
          className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-accent"
        >
          <ArrowRight className="h-4 w-4" /> {isStaff ? "كل التذاكر" : "تذاكري"}
        </Link>

        {ticketQ.isLoading || !t ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
            جارٍ التحميل...
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-xl font-extrabold text-primary">{t.subject}</h1>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {categoryLabel(t.category)} · فُتحت {formatDate(t.created_at)}
                    {isStaff && owner ? ` · ${owner.full_name || owner.username || "مستخدم"}` : ""}
                  </p>
                </div>
                {st && (
                  <span
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${st.cls}`}
                  >
                    {st.label}
                  </span>
                )}
              </div>
              {isStaff && (
                <div className="mt-4 flex gap-2">
                  {closed ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={changing}
                      onClick={() => void setStatus("open")}
                    >
                      <Unlock className="h-4 w-4" /> إعادة فتح
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={changing}
                      onClick={() => void setStatus("closed")}
                    >
                      <Lock className="h-4 w-4" /> إغلاق التذكرة
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 space-y-3">
              {(messagesQ.data ?? []).map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border p-4 ${m.is_staff ? "border-accent/40 bg-accent/5" : "border-border bg-card"}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1 font-bold text-primary">
                      {m.is_staff ? (
                        <>
                          <Headset className="h-4 w-4 text-accent" /> فريق دعم سرعات
                        </>
                      ) : m.author_id === user?.id ? (
                        "أنت"
                      ) : (
                        "صاحب التذكرة"
                      )}
                    </span>
                    <span className="text-muted-foreground">{formatDate(m.created_at)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {m.body}
                  </p>
                </div>
              ))}
            </div>

            {canReply ? (
              <div className="mt-5 rounded-2xl border border-border bg-card p-4">
                <Textarea
                  rows={4}
                  maxLength={5000}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder={isStaff ? "اكتب ردك على المستخدم" : "أضف تفاصيل أو رداً"}
                />
                <Button
                  variant="hero"
                  className="mt-3 w-full"
                  disabled={sending}
                  onClick={() => void send()}
                >
                  {sending ? "جارٍ الإرسال..." : "إرسال"}
                </Button>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-border bg-muted p-4 text-center text-sm text-muted-foreground">
                هذه التذكرة مغلقة. إذا ما زالت المشكلة موجودة، افتح تذكرة جديدة من{" "}
                <Link to="/support" className="font-bold text-accent">
                  صفحة الدعم الفني
                </Link>
                .
              </div>
            )}
          </>
        )}
      </section>
    </PageShell>
  );
}
