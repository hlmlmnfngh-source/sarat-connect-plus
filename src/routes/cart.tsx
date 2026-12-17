import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ImageOff, Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  cart,
  COUNTRIES,
  formatPrice,
  isValidPhone,
  localPrice,
  orderErrorMessage,
  STORE_NAME,
  trackEvent,
  useCart,
  type Country,
} from "@/lib/store";

export const Route = createFileRoute("/cart")({
  head: () => ({ meta: [{ title: `السلة وإتمام الطلب — ${STORE_NAME}` }] }),
  component: CartPage,
});

function CartPage() {
  const { lines } = useCart();
  const navigate = useNavigate();
  const [country, setCountry] = useState<Country>("SA");
  const [form, setForm] = useState({ name: "", phone: "", city: "", address: "", notes: "" });
  const [submitting, setSubmitting] = useState(false);

  // Current prices, shipping and stock come from the database, not from the saved cart.
  const ids = lines.map((l) => l.productId);
  const { data: products = [] } = useQuery({
    queryKey: ["cart-products", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_products")
        .select("id, price, shipping_fee, stock, is_active")
        .in("id", ids);
      if (error) throw error;
      return data;
    },
  });

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const subtotal = lines.reduce(
    (s, l) => s + localPrice(byId.get(l.productId)?.price ?? l.price, country) * l.quantity,
    0,
  );
  const shipping = lines.reduce(
    (m, l) => Math.max(m, localPrice(byId.get(l.productId)?.shipping_fee ?? 0, country)),
    0,
  );
  const total = subtotal + shipping;

  useEffect(() => {
    if (lines.length)
      trackEvent("InitiateCheckout", { value: total, currency: COUNTRIES[country].currency });
    // only once when the page opens with items
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return toast.error("اكتب اسمك الكامل");
    if (!isValidPhone(form.phone, country))
      return toast.error(`رقم الجوال غير صحيح، مثال: ${COUNTRIES[country].phoneHint}`);
    if (form.city.trim().length < 2) return toast.error("اكتب المدينة");
    if (form.address.trim().length < 5) return toast.error("اكتب العنوان بالتفصيل (الحي والشارع)");

    setSubmitting(true);
    const { data, error } = await supabase.rpc("place_store_order", {
      p_customer_name: form.name,
      p_phone: form.phone,
      p_country: country,
      p_city: form.city,
      p_address: form.address,
      p_notes: form.notes || null,
      p_items: lines.map((l) => ({ product_id: l.productId, quantity: l.quantity })),
    });
    setSubmitting(false);

    if (error || !data?.[0]) {
      toast.error(orderErrorMessage(error?.message));
      return;
    }
    const order = data[0];
    // Email the owner; a failure here must not block the buyer.
    void supabase.functions
      .invoke("store-order-notify", { body: { order_id: order.order_id } })
      .catch(() => undefined);
    trackEvent("Purchase", { value: Number(order.total), currency: COUNTRIES[country].currency });
    cart.clear();
    navigate({
      to: "/order-success",
      search: { n: order.order_number, total: Number(order.total), c: country },
    });
  };

  if (lines.length === 0) {
    return (
      <PageShell>
        <div className="container mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-bold">السلة فارغة</h1>
          <Link to="/" className="mt-4 inline-block font-bold text-accent">
            تسوّق المنتجات
          </Link>
        </div>
      </PageShell>
    );
  }

  const field =
    "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

  return (
    <PageShell>
      <div className="container mx-auto grid gap-8 px-4 py-8 lg:grid-cols-5 lg:px-6">
        <section className="lg:col-span-2 lg:order-2">
          <h2 className="mb-4 text-lg font-bold">طلبك</h2>
          <div className="space-y-3">
            {lines.map((l) => {
              const live = byId.get(l.productId);
              const unavailable = live && (!live.is_active || live.stock < l.quantity);
              return (
                <div
                  key={l.productId}
                  className="flex gap-3 rounded-2xl border border-border bg-card p-3"
                >
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                    {l.image ? (
                      <img src={l.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col">
                    <Link
                      to="/products/$slug"
                      params={{ slug: l.slug }}
                      className="line-clamp-2 text-sm font-bold"
                    >
                      {l.name}
                    </Link>
                    <span className="text-sm text-primary">
                      {formatPrice(localPrice(live?.price ?? l.price, country), country)}
                    </span>
                    {unavailable && (
                      <span className="text-xs text-destructive">الكمية غير متوفرة</span>
                    )}
                    <div className="mt-auto flex items-center gap-2">
                      <div className="flex items-center rounded-lg border border-border">
                        <button
                          onClick={() => cart.setQuantity(l.productId, l.quantity + 1)}
                          className="p-1.5"
                          aria-label="زيادة"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-bold">{l.quantity}</span>
                        <button
                          onClick={() => cart.setQuantity(l.productId, l.quantity - 1)}
                          className="p-1.5"
                          aria-label="تقليل"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        onClick={() => cart.remove(l.productId)}
                        className="mr-auto p-1.5 text-muted-foreground hover:text-destructive"
                        aria-label="حذف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 space-y-2 rounded-2xl border border-border bg-card p-4 text-sm">
            <Row label="المجموع" value={formatPrice(subtotal, country)} />
            <Row label="التوصيل" value={shipping > 0 ? formatPrice(shipping, country) : "مجاني"} />
            <div className="border-t border-border pt-2">
              <Row label="الإجمالي (تدفعه عند الاستلام)" value={formatPrice(total, country)} bold />
            </div>
          </div>
        </section>

        <section className="lg:col-span-3 lg:order-1">
          <h1 className="mb-1 text-2xl font-extrabold">إتمام الطلب</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            ما في دفع الآن. بنتصل فيك نأكد الطلب، وبتدفع لما يوصلك.
          </p>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(COUNTRIES) as Country[]).map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setCountry(c)}
                  className={`h-11 rounded-xl border text-sm font-bold ${country === c ? "border-accent bg-accent-soft text-accent" : "border-input"}`}
                >
                  {COUNTRIES[c].label}
                </button>
              ))}
            </div>
            <input
              className={field}
              placeholder="الاسم الكامل"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoComplete="name"
            />
            <input
              className={field}
              placeholder={`رقم الجوال (${COUNTRIES[country].phoneHint})`}
              inputMode="tel"
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              autoComplete="tel"
            />
            <input
              className={field}
              placeholder="المدينة"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <textarea
              className={`${field} h-24 py-2`}
              placeholder="العنوان بالتفصيل (الحي، الشارع، رقم المبنى)"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <input
              className={field}
              placeholder="ملاحظات (اختياري)"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
            <Button type="submit" variant="hero" size="lg" className="w-full" disabled={submitting}>
              {submitting ? "جاري إرسال الطلب..." : `تأكيد الطلب — ${formatPrice(total, country)}`}
            </Button>
          </form>
        </section>
      </div>
    </PageShell>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${bold ? "text-base font-extrabold" : ""}`}>
      <span className={bold ? "" : "text-muted-foreground"}>{label}</span>
      <span>{value}</span>
    </div>
  );
}
