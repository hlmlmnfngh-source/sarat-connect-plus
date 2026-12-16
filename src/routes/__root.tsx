import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/hooks/use-auth";
import { Toaster } from "sonner";
import { Pixels } from "@/components/store/Pixels";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center" dir="rtl">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-accent text-accent-foreground shadow-glow">
        <span className="text-2xl font-extrabold">؟</span>
      </div>
      <h1 className="text-7xl font-extrabold text-primary">٤٠٤</h1>
      <h2 className="mt-4 text-2xl font-bold text-foreground">الصفحة غير موجودة</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        عذرًا، الصفحة التي تبحث عنها غير متوفرة أو تم نقلها. جرّب البحث أو العودة للصفحة الرئيسية.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center justify-center rounded-xl bg-gradient-accent px-6 py-3 text-sm font-bold text-accent-foreground shadow-glow transition hover:opacity-90"
        >
          العودة للرئيسية
        </Link>
        <Link
          to="/search"
          className="inline-flex items-center justify-center rounded-xl border border-border px-6 py-3 text-sm font-bold text-foreground transition hover:bg-muted"
        >
          ابحث في سرعات
        </Link>
        <Link
          to="/help"
          className="inline-flex items-center justify-center rounded-xl border border-border px-6 py-3 text-sm font-bold text-foreground transition hover:bg-muted"
        >
          مركز المساعدة
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    console.error("[Speeds] Root route error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "سرعات — تسوق بالدفع عند الاستلام" },
      { name: "description", content: "منتجات مختارة بتوصيل سريع لكل مدن السعودية والإمارات، والدفع نقداً عند الاستلام." },
      { property: "og:title", content: "سرعات — تسوق بالدفع عند الاستلام" },
      { property: "og:description", content: "منتجات مختارة بتوصيل سريع لكل مدن السعودية والإمارات، والدفع نقداً عند الاستلام." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      
      { name: "twitter:title", content: "سرعات — تسوق بالدفع عند الاستلام" },
      { name: "twitter:description", content: "منتجات مختارة بتوصيل سريع لكل مدن السعودية والإمارات، والدفع نقداً عند الاستلام." },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&family=Cairo:wght@600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Outlet />
        <Pixels />
        <Toaster position="top-center" richColors dir="rtl" />
      </AuthProvider>
    </QueryClientProvider>
  );
}
