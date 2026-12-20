import { Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { STORE_NAME, STORE_WHATSAPP } from "@/lib/store";

export function StoreFooter() {
  const links = [
    { label: "تتبع طلبك", to: "/track" },
    { label: "الأسئلة الشائعة", to: "/help" },
    { label: "من نحن", to: "/about" },
    { label: "الشحن والتوصيل", to: "/shipping" },
    { label: "سياسة الاسترجاع", to: "/returns" },
    { label: "الشروط والأحكام", to: "/terms" },
    { label: "سياسة الخصوصية", to: "/privacy" },
    { label: "تواصل معنا", to: "/contact" },
  ];
  return (
    <footer className="border-t border-border bg-primary text-primary-foreground">
      <div className="container mx-auto grid gap-10 px-4 py-12 md:grid-cols-3 lg:px-6">
        <div>
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-10 items-center rounded-xl bg-white px-2">
              <img
                src="/logo-mark.png"
                alt={STORE_NAME}
                className="h-7 w-auto"
                width={48}
                height={28}
              />
            </div>
            <span className="text-2xl font-extrabold">{STORE_NAME}</span>
          </div>
          <p className="text-sm text-primary-foreground/70">
            منتجات مختارة بعناية، توصيل سريع، والدفع نقداً عند الاستلام في السعودية والإمارات.
          </p>
        </div>
        <div>
          <h4 className="mb-4 text-base font-bold">روابط مهمة</h4>
          <ul className="space-y-2.5 text-sm text-primary-foreground/70">
            {links.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="hover:text-accent">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="mb-4 text-base font-bold">خدمة العملاء</h4>
          {STORE_WHATSAPP ? (
            <a
              href={`https://wa.me/${STORE_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" />
              راسلنا على واتساب
            </a>
          ) : (
            <Link to="/contact" className="text-sm text-primary-foreground/70 hover:text-accent">
              أرسل لنا رسالة
            </Link>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container mx-auto px-4 py-5 text-center text-sm text-primary-foreground/60 lg:px-6">
          <p>
            © {new Date().getFullYear()} {STORE_NAME}. جميع الحقوق محفوظة
          </p>
        </div>
      </div>
    </footer>
  );
}
