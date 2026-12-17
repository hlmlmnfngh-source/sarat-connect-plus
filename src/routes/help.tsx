import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { PageShell, PageHero } from "@/components/site/PageShell";
import { STORE_NAME } from "@/lib/store";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: `الأسئلة الشائعة — ${STORE_NAME}` },
      { name: "description", content: "إجابات عن الطلب والدفع عند الاستلام والتوصيل والاسترجاع." },
    ],
  }),
  component: HelpPage,
});

const faqs = [
  {
    q: "كيف بطلب؟",
    a: "اختار المنتج، اضغط أضف للسلة، وبالسلة اكتب اسمك ورقم جوالك وعنوانك واضغط تأكيد الطلب. ما بتحتاج حساب.",
  },
  { q: "كيف بدفع؟", a: "الدفع نقداً عند الاستلام. ما بتدفع إشي أونلاين." },
  {
    q: "شو بصير بعد ما أطلب؟",
    a: "بنتواصل معك على الجوال أو واتساب نأكد الطلب والعنوان، وبعدها بنشحنه.",
  },
  {
    q: "كم ياخد التوصيل؟",
    a: "عادة من يوم لـ 3 أيام عمل بعد التأكيد، وممكن يزيد للمناطق البعيدة.",
  },
  {
    q: "كيف بعرف وين وصل طلبي؟",
    a: "من صفحة تتبع الطلب، بتكتب رقم الطلب ورقم جوالك وبتشوف حالته.",
  },
  {
    q: "بقدر أرجّع المنتج؟",
    a: "نعم خلال 7 أيام من الاستلام إذا كان بحالته الأصلية. التفاصيل بسياسة الاسترجاع.",
  },
  { q: "بقدر ألغي الطلب؟", a: "نعم قبل الشحن. تواصل معنا بأسرع وقت وبنلغيه." },
];

function HelpPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <PageShell>
      <PageHero title="الأسئلة الشائعة" />
      <section className="container mx-auto max-w-3xl px-4 py-12 lg:px-6">
        <div className="space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className="overflow-hidden rounded-xl border border-border bg-card">
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-right font-bold text-primary"
              >
                <span>{f.q}</span>
                <ChevronDown className={`h-5 w-5 transition ${open === i ? "rotate-180" : ""}`} />
              </button>
              {open === i && (
                <div className="border-t border-border px-5 py-4 text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-muted-foreground">
          ما لقيت جوابك؟{" "}
          <Link to="/contact" className="font-bold text-accent">
            تواصل معنا
          </Link>
        </p>
      </section>
    </PageShell>
  );
}
