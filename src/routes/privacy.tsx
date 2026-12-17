import { createFileRoute } from "@tanstack/react-router";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: `سياسة الخصوصية — ${STORE_NAME}` },
      { name: "description", content: "كيف نجمع بيانات طلبك ونستخدمها ونحميها." },
    ],
  }),
  component: () => (
    <PageShell>
      <PageHero title="سياسة الخصوصية" />
      <section className="container mx-auto max-w-3xl space-y-4 px-4 py-14 lg:px-6">
        {items.map((s) => (
          <div key={s.h} className="rounded-xl border border-border bg-card p-6">
            <h2 className="mb-3 text-xl font-extrabold text-primary">{s.h}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{s.p}</p>
          </div>
        ))}
      </section>
    </PageShell>
  ),
});

const items = [
  {
    h: "البيانات التي نجمعها",
    p: "عند الطلب: اسمك، رقم جوالك، الدولة والمدينة والعنوان، وملاحظاتك. وعند التواصل معنا: اسمك وبريدك ورسالتك. لا نطلب أي بيانات بطاقات بنكية.",
  },
  { h: "كيف نستخدمها", p: "لتأكيد طلبك وتوصيله والتواصل معك بخصوصه، وللرد على رسائلك." },
  {
    h: "مع من نشاركها",
    p: "لا نبيع بياناتك. نشارك بيانات التوصيل فقط مع المورّد وشركة الشحن اللازمين لتوصيل طلبك.",
  },
  {
    h: "الإعلانات والتحليلات",
    p: "قد نستخدم أدوات قياس من Meta وTikTok وSnapchat لقياس أداء إعلاناتنا، وهي قد تستخدم ملفات تعريف الارتباط في متصفحك.",
  },
  {
    h: "الحفظ والأمان",
    p: "نحفظ بيانات الطلبات في قاعدة بيانات محمية ولا يطّلع عليها إلا مدير المتجر.",
  },
  { h: "حقوقك", p: 'تقدر تطلب الاطلاع على بياناتك أو تعديلها أو حذفها عبر صفحة "تواصل معنا".' },
];
