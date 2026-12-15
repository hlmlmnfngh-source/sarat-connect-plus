import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle, Clock } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { verifyLahzaPayment, type LahzaVerifyStatus } from "@/lib/payments";

/**
 * Lahza sends the buyer back here after the hosted checkout. The page asks
 * the server to read the payment back from Lahza and activate the order.
 */
export const Route = createFileRoute("/payment/lahza")({
  validateSearch: (s: Record<string, unknown>) => ({
    order_id: typeof s.order_id === "string" ? s.order_id : undefined,
  }),
  head: () => ({
    meta: [{ title: "تأكيد الدفع — سرعات" }, { name: "robots", content: "noindex" }],
  }),
  component: LahzaReturn,
});

type State = LahzaVerifyStatus | "checking" | "error";

const RETRIES = 5;
const RETRY_MS = 3000;

function LahzaReturn() {
  const { order_id } = useSearch({ from: "/payment/lahza" });
  const { user, loading } = useAuth();
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    if (loading || !user || !order_id) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async (attempt: number) => {
      try {
        const status = await verifyLahzaPayment(order_id);
        if (cancelled) return;
        if (status === "processing" && attempt < RETRIES) {
          timer = setTimeout(() => void check(attempt + 1), RETRY_MS);
          return;
        }
        setState(status);
      } catch (err) {
        console.error("Lahza verification failed:", err);
        if (!cancelled) setState("error");
      }
    };
    void check(1);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loading, user, order_id]);

  const content: Record<State, { icon: React.ReactNode; title: string; text: string }> = {
    checking: {
      icon: <Loader2 className="mx-auto h-14 w-14 animate-spin text-primary" />,
      title: "جارٍ تأكيد الدفع",
      text: "لحظة، عم نتأكد من الدفع مع البنك.",
    },
    paid: {
      icon: <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />,
      title: "تم الدفع بنجاح",
      text: "طلبك صار فعّال، وبتلاقيه بلوحة التحكم.",
    },
    processing: {
      icon: <Clock className="mx-auto h-14 w-14 text-amber-500" />,
      title: "الدفع لسا قيد المعالجة",
      text: "ما وصلنا تأكيد الدفع لهلأ. افتح طلباتك بعد شوي، وإذا ضل معلّق تواصل مع الدعم.",
    },
    failed: {
      icon: <XCircle className="mx-auto h-14 w-14 text-destructive" />,
      title: "ما تم الدفع",
      text: "ما انخصم منك أي مبلغ لهالطلب. بتقدر ترجع وتجرب مرة ثانية.",
    },
    mismatch: {
      icon: <XCircle className="mx-auto h-14 w-14 text-destructive" />,
      title: "في مشكلة بمبلغ الدفع",
      text: "المبلغ المدفوع ما بيطابق سعر الطلب. تواصل مع الدعم الفني وبنحلها معك.",
    },
    refunded: {
      icon: <CheckCircle2 className="mx-auto h-14 w-14 text-muted-foreground" />,
      title: "تم استرجاع هالطلب",
      text: "المبلغ رجع على بطاقتك.",
    },
    error: {
      icon: <XCircle className="mx-auto h-14 w-14 text-destructive" />,
      title: "ما قدرنا نتأكد من الدفع",
      text: "جرّب تحدّث الصفحة بعد دقيقة. إذا انخصم المبلغ وضل الطلب معلّق، تواصل مع الدعم.",
    },
  };

  const shown: State = !order_id ? "error" : !loading && !user ? "error" : state;
  const { icon, title, text } = content[shown];

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        {icon}
        <h1 className="mt-4 text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {!loading && !user ? "سجّل دخولك بنفس الحساب اللي دفعت فيه حتى نأكد الطلب." : text}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/dashboard/buyer"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            طلباتي
          </Link>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            الرئيسية
          </Link>
        </div>
      </div>
    </main>
  );
}
