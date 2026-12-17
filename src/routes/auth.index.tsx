import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Lock, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { STORE_NAME } from "@/lib/store";

// The store has no customer accounts: this page is only for the store owner.
export const Route = createFileRoute("/auth/")({
  head: () => ({
    meta: [{ title: `دخول المدير — ${STORE_NAME}` }, { name: "robots", content: "noindex" }],
  }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const next =
      typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//")
        ? s.next
        : undefined;
    return next ? { next } : {};
  },
  component: AuthPage,
});

function AuthPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { next } = Route.useSearch();

  const goNext = () => {
    if (next) window.location.href = next;
    else navigate({ to: "/admin/store" });
  };

  useEffect(() => {
    if (user) goNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (error) {
      toast.error("البريد أو كلمة المرور غير صحيحة");
      return;
    }
    goNext();
  };

  const field =
    "h-12 w-full rounded-lg border border-input bg-background pr-10 pl-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

  return (
    <div
      dir="rtl"
      className="flex min-h-screen items-center justify-center bg-gradient-hero px-4 py-10"
    >
      <div className="w-full max-w-md rounded-3xl bg-card p-8 shadow-elevated">
        <div className="mb-6 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-accent shadow-glow">
            <Sparkles className="h-6 w-6 text-accent-foreground" />
          </div>
          <h1 className="text-2xl font-extrabold text-primary">دخول مدير {STORE_NAME}</h1>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div className="relative">
            <Mail className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              required
              type="email"
              placeholder="البريد الإلكتروني"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
              autoComplete="email"
            />
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              required
              type="password"
              placeholder="كلمة المرور"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={field}
              autoComplete="current-password"
            />
          </div>
          <Button type="submit" disabled={busy} variant="hero" size="lg" className="w-full">
            {busy ? "..." : "تسجيل الدخول"}
          </Button>
        </form>
        <div className="mt-5 flex justify-between text-sm">
          <Link to="/auth/forgot-password" className="font-bold text-accent">
            نسيت كلمة المرور؟
          </Link>
          <Link to="/" className="text-muted-foreground">
            العودة للمتجر
          </Link>
        </div>
      </div>
    </div>
  );
}
