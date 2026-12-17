import { createFileRoute } from "@tanstack/react-router";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: `سياسة الخصوصية — ${STORE_NAME}` }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const sections = [
    {
      t: "شو بنجمع",
      d: "اسمك، رقم جوالك، دولتك، مدينتك وعنوانك، والمنتجات اللي طلبتها. ما بنطلب منك أي بيانات بطاقة بنكية.",
    },
    {
      t: "ليش بنجمعها",
      d: "عشان نأكد طلبك ونوصله. بنشارك اسمك وجوالك وعنوانك بس مع المورد وشركة الشحن اللي بتوصل الطلب.",
    },
    {
      t: "الإعلانات",
      d: "ممكن نستخدم أدوات قياس من ميتا وتيك توك وسناب شات لنعرف أداء إعلاناتنا. هالأدوات بتستخدم ملفات تعريف الارتباط (كوكيز).",
    },
    {
      t: "مدة الحفظ",
      d: "بنحفظ بيانات الطلب للمدة اللازمة لخدمة ما بعد البيع والسجلات المحاسبية.",
    },
    { t: "حقوقك", d: "تقدر تطلب نسخة من بياناتك أو حذفها من صفحة تواصل معنا." },
  ];
  return (
    <PageShell>
      <PageHero title="سياسة الخصوصية" />
      <section className="container mx-auto max-w-3xl space-y-4 px-4 py-12 lg:px-6">
        {sections.map((s) => (
          <div key={s.t} className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">{s.t}</h2>
            <p className="mt-2 leading-7 text-foreground/80">{s.d}</p>
          </div>
        ))}
      </section>
    </PageShell>
  );
}
