import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { LifeBuoy, MessageSquarePlus, HelpCircle, ChevronLeft, Inbox } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toArabicError } from "@/lib/errors";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_STATUS,
  categoryLabel,
  formatDate,
  type SupportCategory,
  type SupportStatus,
} from "@/lib/support";

export const Route = createFileRoute("/support/")({
  head: () => ({
    meta: [
      { title: "الدعم الفني — سرعات" },
      { name: "description", content: "افتح تذكرة دعم فني وتابع الرد عليها من فريق سرعات." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SupportPage,
});

const schema = z.object({
  subject: z.string().trim().min(3, "اكتب عنواناً أوضح للمشكلة").max(150, "العنوان طويل جداً"),
  body: z.string().trim().min(10, "اشرح المشكلة بتفصيل أكثر").max(5000, "الرسالة طويلة جداً"),
});

function SupportPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<SupportCategory>("other");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data: tickets, isLoading } = useQuery({
    queryKey: ["support-tickets", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_tickets")
        .select("id,subject,category,status,last_reply_at,created_at")
        .eq("user_id", user!.id)
        .order("last_reply_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const parsed = schema.safeParse({ subject, body });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSubmitting(true);
    const { data: ticket, error } = await supabase
      .from("support_tickets")
      .insert({ user_id: user.id, category, subject: parsed.data.subject })
      .select("id")
      .single();
    if (error || !ticket) {
      setSubmitting(false);
      toast.error(toArabicError(error, "تعذّر فتح التذكرة، حاول مرة أخرى"));
      return;
    }
    const { error: msgError } = await supabase
      .from("support_messages")
      .insert({ ticket_id: ticket.id, author_id: user.id, body: parsed.data.body });
    setSubmitting(false);
    if (msgError) {
      toast.error(
        toArabicError(msgError, "فُتحت التذكرة لكن تعذّر حفظ رسالتك، أضفها من صفحة التذكرة"),
      );
    } else {
      toast.success("تم فتح التذكرة، سنرد عليك قريباً");
    }
    setSubject("");
    setBody("");
    setShowForm(false);
    queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
    navigate({ to: "/support/$id", params: { id: ticket.id } });
  }

  return (
    <PageShell>
      <PageHero title="الدعم الفني" subtitle="افتح تذكرة وتابع رد فريق سرعات عليها من هنا" />
      <section className="container mx-auto max-w-3xl space-y-6 px-4 py-10 lg:px-6">
        <Link
          to="/help"
          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm transition hover:border-accent"
        >
          <span className="flex items-center gap-2 font-bold text-primary">
            <HelpCircle className="h-5 w-5 text-accent" />
            قبل فتح تذكرة، قد تجد إجابتك في الأسئلة الشائعة
          </span>
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        </Link>

        {!loading && !user ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <LifeBuoy className="mx-auto mb-3 h-9 w-9 text-accent" />
            <p className="font-bold text-primary">سجّل الدخول لتفتح تذكرة وتتابع الرد عليها</p>
            <p className="mt-1 text-sm text-muted-foreground">
              ليس لديك حساب؟ راسلنا من صفحة تواصل معنا.
            </p>
            <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
              <Link to="/auth">
                <Button variant="hero" className="w-full">
                  تسجيل الدخول
                </Button>
              </Link>
              <Link to="/contact">
                <Button variant="outline" className="w-full">
                  تواصل معنا
                </Button>
              </Link>
            </div>
          </div>
        ) : user ? (
          <>
            {showForm ? (
              <form
                onSubmit={submit}
                className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft"
              >
                <h2 className="text-lg font-extrabold text-primary">تذكرة جديدة</h2>
                <div className="space-y-1.5">
                  <Label htmlFor="cat">نوع المشكلة</Label>
                  <select
                    id="cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportCategory)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="subject">العنوان</Label>
                  <Input
                    id="subject"
                    value={subject}
                    maxLength={150}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="مثال: رفعت وثيقة الهوية ولم تتغير الحالة"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="body">اشرح المشكلة</Label>
                  <Textarea
                    id="body"
                    rows={6}
                    value={body}
                    maxLength={5000}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="ماذا حدث؟ وفي أي صفحة؟ وما رسالة الخطأ إن ظهرت؟"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" variant="hero" className="flex-1" disabled={submitting}>
                    {submitting ? "جارٍ الإرسال..." : "إرسال التذكرة"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowForm(false)}
                    disabled={submitting}
                  >
                    إلغاء
                  </Button>
                </div>
              </form>
            ) : (
              <Button variant="hero" size="lg" className="w-full" onClick={() => setShowForm(true)}>
                <MessageSquarePlus className="h-5 w-5" /> افتح تذكرة دعم جديدة
              </Button>
            )}

            <div>
              <h2 className="mb-3 text-lg font-extrabold text-primary">تذاكري</h2>
              {isLoading ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  جارٍ التحميل...
                </div>
              ) : !tickets || tickets.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  <Inbox className="mx-auto mb-2 h-7 w-7" />
                  لم تفتح أي تذكرة بعد.
                </div>
              ) : (
                <div className="space-y-3">
                  {tickets.map((t) => {
                    const st = SUPPORT_STATUS[t.status as SupportStatus] ?? SUPPORT_STATUS.open;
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
                              {categoryLabel(t.category)} · آخر تحديث {formatDate(t.last_reply_at)}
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
            </div>
          </>
        ) : null}
      </section>
    </PageShell>
  );
}
