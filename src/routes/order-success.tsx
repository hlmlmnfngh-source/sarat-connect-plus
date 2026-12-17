import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { z } from "zod";
import { PageShell } from "@/components/site/PageShell";
import { formatPrice, STORE_NAME, STORE_WHATSAPP, type Country } from "@/lib/store";

const search = z.object({
  n: z.coerce.number().optional(),
  total: z.coerce.number().optional(),
  c: z.enum(["SA", "AE"]).optional(),
});

export const Route = createFileRoute("/order-success")({
  validateSearch: (s: Record<string, unknown>) => {
    const r = search.safeParse(s);
    return r.success ? r.data : {};
  },
  head: () => ({
    meta: [{ title: `تم استلام طلبك — ${STORE_NAME}` }, { name: "robots", content: "noindex" }],
  }),
  component: OrderSuccess,
});

function OrderSuccess() {
  const { n, total, c } = Route.useSearch();
  const country: Country = c ?? "SA";
  return (
    <PageShell>
      <div className="container mx-auto max-w-lg px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-16 w-16 text-success" />
        <h1 className="mt-4 text-2xl font-extrabold">تم استلام طلبك</h1>
        {n && <p className="mt-2 text-muted-foreground">رقم الطلب: #{n}</p>}
        {total !== undefined && (
          <p className="mt-1 text-muted-foreground">
            المبلغ عند الاستلام: {formatPrice(total, country)}
          </p>
        )}
        <p className="mt-6 leading-7">بنتصل فيك خلال 24 ساعة نأكد الطلب. خلّي جوالك قريب منك.</p>
        {STORE_WHATSAPP && (
          <a
            href={`https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(`مرحبا، بخصوص طلبي رقم #${n ?? ""}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" />
            تواصل معنا على واتساب
          </a>
        )}
        <div className="mt-6 flex justify-center gap-6">
          {n && (
            <Link to="/track" search={{ n }} className="font-bold text-accent">
              تتبع طلبك
            </Link>
          )}
          <Link to="/" className="font-bold text-accent">
            متابعة التسوق
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
