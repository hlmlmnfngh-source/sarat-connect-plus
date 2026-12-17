import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Clock, MessageCircle, Package } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { STORE_NAME, STORE_WHATSAPP } from "@/lib/store";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: `تواصل معنا — ${STORE_NAME}` }] }),
  component: ContactPage,
});

const schema = z.object({
  name: z.string().trim().min(2, "الاسم قصير جداً").max(100),
  email: z.string().trim().email("بريد غير صالح").max(255),
  message: z.string().trim().min(10, "الرسالة قصيرة جداً").max(1000),
});

function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from("contact_messages").insert({
      user_id: null,
      name: parsed.data.name,
      email: parsed.data.email,
      message: parsed.data.message,
    });
    setSubmitting(false);
    if (error) {
      toast.error("تعذّر إرسال رسالتك، حاول مرة أخرى");
      return;
    }
    toast.success("وصلتنا رسالتك، بنرد عليك قريباً");
    setForm({ name: "", email: "", message: "" });
  };

  const field =
    "h-11 w-full rounded-lg border border-input bg-background px-3 outline-none focus:border-accent";

  return (
    <PageShell>
      <PageHero title="تواصل معنا" subtitle="عندك سؤال عن منتج أو عن طلبك؟ احنا هون." />
      <section className="container mx-auto grid gap-8 px-4 py-12 lg:grid-cols-2 lg:px-6">
        <div className="space-y-4">
          {STORE_WHATSAPP && (
            <a
              href={`https://wa.me/${STORE_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 hover:border-accent"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#25D366] text-white">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="font-bold text-primary">واتساب</div>
                <div className="text-sm text-muted-foreground">أسرع طريقة للتواصل معنا</div>
              </div>
            </a>
          )}
          <Info I={Package} t="استفسار عن طلب" v="اكتب رقم الطلب برسالتك عشان نخدمك أسرع" />
          <Info I={Clock} t="أوقات الرد" v="يومياً من 10 الصبح لـ 10 بالليل بتوقيت السعودية" />
        </div>
        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft"
        >
          <div>
            <label className="mb-1.5 block text-sm font-bold">الاسم</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={field}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold">البريد الإلكتروني</label>
            <input
              type="email"
              dir="ltr"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={field}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold">الرسالة</label>
            <textarea
              rows={5}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full rounded-lg border border-input bg-background p-3 outline-none focus:border-accent"
            />
          </div>
          <Button type="submit" variant="hero" size="xl" className="w-full" disabled={submitting}>
            {submitting ? "جارٍ الإرسال..." : "إرسال الرسالة"}
          </Button>
        </form>
      </section>
    </PageShell>
  );
}

function Info({ I, t, v }: { I: typeof Clock; t: string; v: string }) {
  return (
    <div className="flex items-start gap-4 rounded-xl border border-border bg-card p-5">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gradient-accent text-accent-foreground">
        <I className="h-5 w-5" />
      </div>
      <div>
        <div className="font-bold text-primary">{t}</div>
        <div className="text-sm text-muted-foreground">{v}</div>
      </div>
    </div>
  );
}
