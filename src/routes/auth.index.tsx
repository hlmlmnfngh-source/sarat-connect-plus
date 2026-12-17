import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/site/PageShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

// The store has no customer accounts: customers order as guests. This page is
// only for the owner to reach the store dashboard, so there is no sign-up.
export const Route = createFileRoute("/auth/")({
  head: () => ({
    meta: [{ title: "دخول المدير — سرعات" }, { name: "robots", content: "noindex" }],
  }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const next =
      typeof s.next === "string" &&
      s.next.startsWith("/") &&
      !s.next.startsWith("//") &&
      !s.next.includes("\\")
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
  const target = next ?? "/admin/store";

  useEffect(() => {
    if (user) window.location.assign(target);
  }, [user, target]);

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
    navigate({ to: "/admin/store" });
  };

  const google = async () => {
    setBusy(true);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + target },
    });
    if (error) {
      toast.error("تعذّر الدخول بجوجل");
      setBusy(false);
      return;
    }
    if (data.url) window.location.assign(data.url);
  };

  return (
    <PageShell>
      <div className="container mx-auto flex max-w-md flex-col px-4 py-16">
        <h1 className="mb-2 text-center text-2xl font-extrabold text-primary">دخول مدير المتجر</h1>
        <p className="mb-8 text-center text-sm text-muted-foreground">
          الطلب من المتجر لا يحتاج حساباً. هذه الصفحة لإدارة المتجر فقط.
        </p>
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-sm font-bold">
              <Mail className="h-4 w-4" /> البريد الإلكتروني
            </span>
            <input
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-sm font-bold">
              <Lock className="h-4 w-4" /> كلمة المرور
            </span>
            <input
              type="password"
              required
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
            />
          </label>
          <Button type="submit" variant="hero" className="w-full" disabled={busy}>
            دخول
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={google}
            disabled={busy}
          >
            الدخول بحساب جوجل
          </Button>
          <Link to="/auth/forgot-password" className="block text-center text-sm text-accent">
            نسيت كلمة المرور؟
          </Link>
        </form>
      </div>
    </PageShell>
  );
}
