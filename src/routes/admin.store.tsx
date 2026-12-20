import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  buildCategoryTree,
  formatPrice,
  safeImageUrl,
  type Country,
  type StoreCategory,
  type StoreOrder,
  type StoreProduct,
} from "@/lib/store";

export const Route = createFileRoute("/admin/store")({
  head: () => ({ meta: [{ title: "لوحة المتجر" }, { name: "robots", content: "noindex" }] }),
  component: AdminStore,
});

const STATUSES: Record<string, { label: string; cls: string }> = {
  new: { label: "جديد", cls: "bg-accent-soft text-accent" },
  confirmed: { label: "مؤكد", cls: "bg-blue-100 text-blue-700" },
  shipped: { label: "تم الشحن", cls: "bg-amber-100 text-amber-700" },
  delivered: { label: "تم التسليم", cls: "bg-green-100 text-green-700" },
  refused: { label: "مرفوض", cls: "bg-red-100 text-red-700" },
  returned: { label: "مرتجع", cls: "bg-red-100 text-red-700" },
  cancelled: { label: "ملغي", cls: "bg-muted text-muted-foreground" },
};

type OrderLine = {
  name: string;
  quantity: number;
  unit_price: number;
  supplier_sku: string | null;
};

function AdminStore() {
  const { user, loading } = useAuth();
  const { data: isAdmin, isLoading } = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id)
        .eq("role", "admin")
        .maybeSingle();
      return Boolean(data);
    },
  });

  if (loading || (user && isLoading)) {
    return (
      <PageShell>
        <div className="py-20 text-center text-muted-foreground">جاري التحميل...</div>
      </PageShell>
    );
  }
  if (!user) {
    return (
      <PageShell>
        <div className="py-20 text-center">
          <p>سجّل دخولك بحساب المدير.</p>
          <Link
            to="/auth"
            search={{ next: "/admin/store" }}
            className="mt-3 inline-block font-bold text-accent"
          >
            تسجيل الدخول
          </Link>
        </div>
      </PageShell>
    );
  }
  if (!isAdmin) {
    return (
      <PageShell>
        <div className="py-20 text-center text-destructive">هذه الصفحة لمدير المتجر فقط.</div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="container mx-auto px-4 py-8 lg:px-6">
        <h1 className="mb-6 text-2xl font-extrabold">لوحة المتجر</h1>
        <Tabs defaultValue="orders" dir="rtl">
          <TabsList>
            <TabsTrigger value="orders">الطلبات</TabsTrigger>
            <TabsTrigger value="products">المنتجات</TabsTrigger>
            <TabsTrigger value="categories">التصنيفات</TabsTrigger>
            <TabsTrigger value="messages">الرسائل</TabsTrigger>
          </TabsList>
          <TabsContent value="orders" className="mt-6">
            <OrdersTab />
          </TabsContent>
          <TabsContent value="products" className="mt-6">
            <ProductsTab />
          </TabsContent>
          <TabsContent value="categories" className="mt-6">
            <CategoriesTab />
          </TabsContent>
          <TabsContent value="messages" className="mt-6">
            <MessagesTab />
          </TabsContent>
        </Tabs>
      </div>
    </PageShell>
  );
}

// ---------------- Messages (contact form) ----------------

function MessagesTab() {
  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["admin-contact-messages"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contact_messages")
        .select("id,name,email,message,created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <p className="text-muted-foreground">جاري التحميل...</p>;
  if (messages.length === 0) return <p className="text-muted-foreground">لا توجد رسائل بعد.</p>;

  return (
    <ul className="space-y-3">
      {messages.map((m) => (
        <li key={m.id} className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">{m.name}</span>
            <span className="text-xs text-muted-foreground">
              {new Date(m.created_at).toLocaleString("ar-SA-u-nu-latn")}
            </span>
          </div>
          <p dir="ltr" className="text-right text-sm text-accent">
            {m.email}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm leading-6">{m.message}</p>
        </li>
      ))}
    </ul>
  );
}

// ---------------- Orders ----------------

function OrdersTab() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>("all");
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data;
    },
  });

  const shown = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  const stats = useMemo(() => {
    const delivered = orders.filter((o) => o.status === "delivered");
    return {
      count: orders.length,
      fresh: orders.filter((o) => o.status === "new").length,
      revenue: delivered.reduce((s, o) => s + Number(o.total), 0),
      profit: delivered.reduce((s, o) => s + Number(o.total) - Number(o.cost_total), 0),
      deliveryRate: orders.length
        ? Math.round(
            (delivered.length /
              Math.max(
                1,
                orders.filter((o) => ["delivered", "refused", "returned"].includes(o.status))
                  .length,
              )) *
              100,
          )
        : 0,
    };
  }, [orders]);

  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("store_orders").update({ status }).eq("id", id);
    if (error) return toast.error("تعذّر تحديث الحالة");
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  };

  const exportCsv = () => {
    const rows = shown.filter((o) => ["new", "confirmed"].includes(o.status));
    if (!rows.length) return toast.error("لا توجد طلبات جديدة أو مؤكدة للتصدير");
    const header = [
      "رقم الطلب",
      "الاسم",
      "الجوال",
      "الدولة",
      "المدينة",
      "العنوان",
      "المنتجات",
      "SKU",
      "الكمية",
      "المبلغ عند الاستلام",
      "العملة",
      "ملاحظات",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((o) => {
      const items = (o.items as unknown as OrderLine[]) ?? [];
      return [
        o.order_number,
        o.customer_name,
        o.phone,
        o.country === "AE" ? "الإمارات" : "السعودية",
        o.city,
        o.address,
        items.map((i) => i.name).join(" | "),
        items.map((i) => i.supplier_sku ?? "").join(" | "),
        items.map((i) => i.quantity).join(" | "),
        o.total,
        o.currency,
        o.notes ?? "",
      ]
        .map(esc)
        .join(",");
    });
    const blob = new Blob(["﻿" + [header.map(esc).join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /** CSV in the exact column layout of Zambeel's manual order upload template. */
  const exportZambeel = () => {
    const rows = shown.filter((o) => ["new", "confirmed"].includes(o.status));
    if (!rows.length) return toast.error("لا توجد طلبات جديدة أو مؤكدة للتصدير");
    const header = [
      "رقم مرجع الطلب",
      "اسم العميل",
      "العنوان",
      "مدينة التوصيل",
      "دولة التوصيل",
      "رقم هاتف العميل",
      "رمز المنتج (SKU)",
      "الكمية",
      "السعر",
      "رسوم الشحن",
      "الخصم",
      "المبلغ الإجمالي",
      "طريقة الدفع",
      "اسم المنتج على موقعك",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const intlPhone = (phone: string, country: string) => {
      const digits = phone.replace(/\D/g, "").replace(/^00/, "");
      const cc = country === "AE" ? "971" : "966";
      if (digits.startsWith(cc)) return digits;
      return cc + digits.replace(/^0/, "");
    };
    const lines: string[] = [];
    for (const o of rows) {
      const items = (o.items as unknown as OrderLine[]) ?? [];
      items.forEach((i, idx) => {
        lines.push(
          [
            o.order_number,
            o.customer_name,
            o.address,
            o.city,
            o.country === "AE" ? "United Arab Emirates" : "Saudi Arabia",
            intlPhone(o.phone, o.country),
            i.supplier_sku ?? "",
            i.quantity,
            i.unit_price,
            idx === 0 ? o.shipping_total : 0,
            0,
            // the order total is written once, on the order's first line
            idx === 0 ? o.total : 0,
            "COD",
            i.name,
          ]
            .map(esc)
            .join(","),
        );
      });
    }
    const blob = new Blob(["\uFEFF" + [header.map(esc).join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `zambeel-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="كل الطلبات" value={String(stats.count)} />
        <Stat label="طلبات جديدة" value={String(stats.fresh)} />
        <Stat label="مبيعات مُسلّمة" value={formatPrice(stats.revenue)} />
        <Stat label="صافي الربح (قبل الإعلان)" value={formatPrice(stats.profit)} />
        <Stat label="نسبة التسليم" value={`${stats.deliveryRate}%`} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-10 rounded-xl border border-input bg-card px-3 text-sm"
        >
          <option value="all">كل الحالات</option>
          {Object.entries(STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <Button variant="outline" onClick={exportCsv}>
          <Download className="h-4 w-4" />
          تصدير الطلبات الجديدة والمؤكدة (CSV) للمورد
        </Button>
        <Button variant="outline" onClick={exportZambeel}>
          <Download className="h-4 w-4" />
          تصدير بصيغة زنبيل (CSV)
        </Button>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">جاري التحميل...</p>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
          لا توجد طلبات.
        </p>
      ) : (
        <div className="space-y-3">
          {shown.map((o) => (
            <OrderCard key={o.id} order={o} onStatus={setStatus} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order: o,
  onStatus,
}: {
  order: StoreOrder;
  onStatus: (id: string, s: string) => void;
}) {
  const items = (o.items as unknown as OrderLine[]) ?? [];
  const country = (o.country as Country) ?? "SA";
  const profit = Number(o.total) - Number(o.cost_total);
  const waPhone = o.phone.replace(/[^0-9]/g, "").replace(/^0/, country === "AE" ? "971" : "966");
  const s = STATUSES[o.status] ?? STATUSES.new;
  return (
    <article className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold">#{o.order_number}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${s.cls}`}>
              {s.label}
            </span>
          </div>
          <p className="mt-1 text-sm">
            {o.customer_name} · <span dir="ltr">{o.phone}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {country === "AE" ? "الإمارات" : "السعودية"} · {o.city} · {o.address}
          </p>
          {o.notes && <p className="mt-1 text-xs text-muted-foreground">ملاحظة: {o.notes}</p>}
        </div>
        <div className="text-left text-sm">
          <div className="font-extrabold">{formatPrice(o.total, country)}</div>
          <div className={profit >= 0 ? "text-success" : "text-destructive"}>
            ربح: {formatPrice(profit, country)}
          </div>
          <div className="text-xs text-muted-foreground">
            {new Date(o.created_at).toLocaleString("ar")}
          </div>
        </div>
      </div>
      <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
        {items.map((i, idx) => (
          <li key={idx}>
            {i.quantity} × {i.name}
            {i.supplier_sku && (
              <span className="text-xs text-muted-foreground"> ({i.supplier_sku})</span>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          value={o.status}
          onChange={(e) => onStatus(o.id, e.target.value)}
          className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
        >
          {Object.entries(STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <a
          href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`مرحبا ${o.customer_name}، معك متجرنا بخصوص طلبك رقم #${o.order_number} بقيمة ${formatPrice(o.total, country)}. نأكد الطلب والعنوان: ${o.city}، ${o.address}؟`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#25D366] px-3 text-sm font-bold text-white"
        >
          <MessageCircle className="h-4 w-4" />
          تأكيد عبر واتساب
        </a>
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-extrabold">{value}</div>
    </div>
  );
}

// ---------------- Categories ----------------

/** All categories, hidden ones included (the admin RLS policy allows it). */
function useAdminCategories() {
  return useQuery({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_categories")
        .select("*")
        .order("sort_order")
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}

const EMPTY_CATEGORY = {
  name: "",
  slug: "",
  icon: "",
  parent_id: "",
  sort_order: "0",
  image_url: "",
};

function CategoriesTab() {
  const qc = useQueryClient();
  const { data: all = [], isLoading } = useAdminCategories();
  const tree = useMemo(() => buildCategoryTree(all), [all]);
  const [editing, setEditing] = useState<StoreCategory | "new" | null>(null);
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [saving, setSaving] = useState(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["store-categories"] });
  };

  const open = (c: StoreCategory | "new", parentId = "") => {
    setEditing(c);
    setForm(
      c === "new"
        ? { ...EMPTY_CATEGORY, parent_id: parentId }
        : {
            name: c.name,
            slug: c.slug,
            icon: c.icon ?? "",
            parent_id: c.parent_id ?? "",
            sort_order: String(c.sort_order),
            image_url: c.image_url ?? "",
          },
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("اكتب اسم التصنيف");
    const slug = /^[a-z0-9-]+$/.test(form.slug.trim())
      ? form.slug.trim()
      : slugify(form.slug || form.name);
    const image = form.image_url.trim();
    if (image && !/^https:\/\//.test(image))
      return toast.error("رابط الصورة لازم يبدأ بـ https://");
    const row = {
      name: form.name.trim(),
      slug,
      icon: form.icon.trim() || null,
      parent_id: form.parent_id || null,
      sort_order: Math.floor(Number(form.sort_order) || 0),
      image_url: image || null,
    };
    if (editing !== "new" && editing && row.parent_id === editing.id)
      return toast.error("التصنيف ما بيكون تابع لنفسه");
    setSaving(true);
    const { error } =
      editing === "new"
        ? await supabase.from("store_categories").insert(row)
        : await supabase
            .from("store_categories")
            .update(row)
            .eq("id", (editing as StoreCategory).id);
    setSaving(false);
    if (error)
      return toast.error(error.code === "23505" ? "الرابط مستخدم لتصنيف ثاني" : "تعذّر الحفظ");
    toast.success("انحفظ التصنيف");
    setEditing(null);
    refresh();
  };

  const toggle = async (c: StoreCategory) => {
    const { error } = await supabase
      .from("store_categories")
      .update({ is_active: !c.is_active })
      .eq("id", c.id);
    if (error) return toast.error("تعذّر التعديل");
    refresh();
  };

  const remove = async (c: StoreCategory) => {
    const subs = all.filter((x) => x.parent_id === c.id).length;
    const msg = subs
      ? `حذف "${c.name}" مع ${subs} تصنيف فرعي؟ المنتجات ما بتنحذف، بس بتصير بدون تصنيف.`
      : `حذف "${c.name}"؟ المنتجات ما بتنحذف، بس بتصير بدون تصنيف.`;
    if (!window.confirm(msg)) return;
    const { error } = await supabase.from("store_categories").delete().eq("id", c.id);
    if (error) return toast.error("تعذّر الحذف");
    refresh();
  };

  const field =
    "h-10 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

  const row = (c: StoreCategory, sub = false) => (
    <div
      key={c.id}
      className={`flex items-center gap-3 rounded-xl border border-border bg-card p-3 ${sub ? "mr-8" : ""} ${c.is_active ? "" : "opacity-60"}`}
    >
      <span className="w-6 text-center text-lg" aria-hidden="true">
        {c.icon ?? (sub ? "•" : "")}
      </span>
      <div className="flex-1">
        <div className="font-bold">
          {c.name} {!c.is_active && <span className="text-xs text-muted-foreground">(مخفي)</span>}
        </div>
        <div className="text-xs text-muted-foreground" dir="ltr">
          /categories/{c.slug}
        </div>
      </div>
      {!sub && (
        <button
          onClick={() => open("new", c.id)}
          className="p-2 text-muted-foreground hover:text-foreground"
          aria-label="تصنيف فرعي جديد"
        >
          <Plus className="h-4 w-4" />
        </button>
      )}
      <button
        onClick={() => toggle(c)}
        className="p-2 text-muted-foreground hover:text-foreground"
        aria-label={c.is_active ? "إخفاء" : "إظهار"}
      >
        {c.is_active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
      <button
        onClick={() => open(c)}
        className="p-2 text-muted-foreground hover:text-foreground"
        aria-label="تعديل"
      >
        <Pencil className="h-4 w-4" />
      </button>
      <button
        onClick={() => remove(c)}
        className="p-2 text-muted-foreground hover:text-destructive"
        aria-label="حذف"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="max-w-3xl">
      {editing ? (
        <form
          onSubmit={save}
          className="mb-6 space-y-4 rounded-2xl border border-border bg-card p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">
              {editing === "new" ? "تصنيف جديد" : "تعديل تصنيف"}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 text-muted-foreground"
              aria-label="إغلاق"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled label="الاسم">
              <input
                className={field}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Labeled>
            <Labeled label="تابع لـ">
              <select
                className={field}
                value={form.parent_id}
                onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
              >
                <option value="">تصنيف رئيسي</option>
                {tree
                  .filter((c) => editing === "new" || c.id !== editing.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </Labeled>
            <Labeled label="أيقونة (إيموجي، اختياري)">
              <input
                className={field}
                value={form.icon}
                onChange={(e) => setForm({ ...form, icon: e.target.value })}
                placeholder="👕"
              />
            </Labeled>
            <Labeled label="ترتيب الظهور">
              <input
                className={field}
                inputMode="numeric"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
              />
            </Labeled>
            <Labeled label="رابط التصنيف (اختياري، إنجليزي)">
              <input
                className={field}
                dir="ltr"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="men-shoes"
              />
            </Labeled>
            <Labeled label="رابط صورة (اختياري)">
              <input
                className={field}
                dir="ltr"
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                placeholder="https://..."
              />
            </Labeled>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="hero" disabled={saving}>
              {saving ? "جاري الحفظ..." : "حفظ"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              إلغاء
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="hero" onClick={() => open("new")} className="mb-4">
          <Plus className="h-4 w-4" />
          تصنيف رئيسي جديد
        </Button>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">جاري التحميل...</p>
      ) : (
        <div className="space-y-2">
          {tree.map((c) => (
            <div key={c.id} className="space-y-2">
              {row(c)}
              {c.children.map((s) => row(s, true))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------- Products ----------------

const EMPTY_FORM = {
  name: "",
  slug: "",
  category: "عام",
  category_id: "",
  description: "",
  price: "",
  compare_at_price: "",
  cost_price: "",
  shipping_fee: "0",
  stock: "0",
  supplier: "زنبيل",
  supplier_sku: "",
  video_url: "",
  images: [] as string[],
  is_active: true,
  sort_order: "0",
};

type ProductForm = typeof EMPTY_FORM;

function slugify(s: string) {
  const base = s
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || `p-${Date.now().toString(36)}`;
}

function ProductsTab() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<StoreProduct | "new" | null>(null);
  const { data: products = [], isLoading } = useQuery({
    queryKey: ["admin-products"],
    queryFn: async () => {
      // Cost and supplier columns are owner-only, so read through the RPC.
      const { data, error } = await supabase.rpc("admin_store_products");
      if (error) throw error;
      return data;
    },
  });

  const remove = async (p: StoreProduct) => {
    if (!window.confirm(`حذف "${p.name}"؟`)) return;
    const { error } = await supabase.from("store_products").delete().eq("id", p.id);
    if (error) return toast.error("تعذّر الحذف");
    qc.invalidateQueries({ queryKey: ["admin-products"] });
    qc.invalidateQueries({ queryKey: ["store-products"] });
  };

  if (editing) {
    return (
      <ProductEditor
        product={editing === "new" ? null : editing}
        onDone={() => {
          setEditing(null);
          qc.invalidateQueries({ queryKey: ["admin-products"] });
          qc.invalidateQueries({ queryKey: ["store-products"] });
        }}
      />
    );
  }

  return (
    <div>
      <Button variant="hero" onClick={() => setEditing("new")} className="mb-4">
        <Plus className="h-4 w-4" />
        منتج جديد
      </Button>
      {isLoading ? (
        <p className="text-muted-foreground">جاري التحميل...</p>
      ) : products.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
          ما في منتجات بعد. ضيف أول منتج من زنبيل.
        </p>
      ) : (
        <div className="space-y-2">
          {products.map((p) => {
            const margin = Number(p.price) - Number(p.cost_price);
            return (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {p.images?.[0] && (
                    <img src={p.images[0]} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="font-bold">
                    {p.name}{" "}
                    {!p.is_active && <span className="text-xs text-muted-foreground">(مخفي)</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    بيع {formatPrice(p.price)} · جملة {formatPrice(p.cost_price)} · ربح القطعة{" "}
                    {formatPrice(margin)} · مخزون {p.stock}
                  </div>
                </div>
                <button
                  onClick={() => setEditing(p)}
                  className="p-2 text-muted-foreground hover:text-foreground"
                  aria-label="تعديل"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => remove(p)}
                  className="p-2 text-muted-foreground hover:text-destructive"
                  aria-label="حذف"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProductEditor({ product, onDone }: { product: StoreProduct | null; onDone: () => void }) {
  const [f, setF] = useState<ProductForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const { data: allCategories = [] } = useAdminCategories();
  const categoryTree = useMemo(() => buildCategoryTree(allCategories), [allCategories]);
  const categoryName = (id: string) => allCategories.find((c) => c.id === id)?.name ?? "";

  useEffect(() => {
    if (!product) return setF(EMPTY_FORM);
    setF({
      name: product.name,
      slug: product.slug,
      category: product.category,
      category_id: product.category_id ?? "",
      description: product.description,
      price: String(product.price),
      compare_at_price: product.compare_at_price == null ? "" : String(product.compare_at_price),
      cost_price: String(product.cost_price),
      shipping_fee: String(product.shipping_fee),
      stock: String(product.stock),
      supplier: product.supplier,
      supplier_sku: product.supplier_sku ?? "",
      video_url: product.video_url ?? "",
      images: product.images ?? [],
      is_active: product.is_active,
      sort_order: String(product.sort_order),
    });
  }, [product]);

  const set =
    (k: keyof ProductForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF((prev) => ({ ...prev, [k]: e.target.value }));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
        toast.error(`${file.name}: صورة فقط وحجمها أقل من 5 ميغا`);
        continue;
      }
      const path = `${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
      const { error } = await supabase.storage
        .from("store-products")
        .upload(path, file, { contentType: file.type });
      if (error) {
        toast.error("تعذّر رفع الصورة");
        continue;
      }
      urls.push(supabase.storage.from("store-products").getPublicUrl(path).data.publicUrl);
    }
    setUploading(false);
    setF((prev) => ({ ...prev, images: [...prev.images, ...urls] }));
  };

  const uploadVideo = async (file: File | undefined) => {
    if (!file) return;
    if (!/^video\/(mp4|webm|quicktime)$/.test(file.type) || file.size > 50 * 1024 * 1024) {
      return toast.error("فيديو mp4 أو webm وحجمه أقل من 50 ميغا");
    }
    setUploading(true);
    const path = `${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase() || "mp4"}`;
    const { error } = await supabase.storage
      .from("store-products")
      .upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) return toast.error("تعذّر رفع الفيديو");
    const url = supabase.storage.from("store-products").getPublicUrl(path).data.publicUrl;
    setF((prev) => ({ ...prev, video_url: url }));
    toast.success("تم رفع الفيديو");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(f.price);
    if (!f.name.trim()) return toast.error("اكتب اسم المنتج");
    if (!(price > 0)) return toast.error("اكتب سعر البيع");
    const row = {
      name: f.name.trim(),
      slug: f.slug.trim() ? slugify(f.slug) : slugify(f.name),
      category: categoryName(f.category_id) || f.category.trim() || "عام",
      category_id: f.category_id || null,
      description: f.description,
      price,
      compare_at_price: f.compare_at_price ? Number(f.compare_at_price) : null,
      cost_price: Number(f.cost_price) || 0,
      shipping_fee: Number(f.shipping_fee) || 0,
      stock: Math.max(0, Math.floor(Number(f.stock) || 0)),
      supplier: f.supplier.trim() || "زنبيل",
      supplier_sku: f.supplier_sku.trim() || null,
      video_url: f.video_url.trim() || null,
      images: f.images,
      is_active: f.is_active,
      sort_order: Math.floor(Number(f.sort_order) || 0),
    };
    setSaving(true);
    const { error } = product
      ? await supabase.from("store_products").update(row).eq("id", product.id)
      : await supabase.from("store_products").insert(row);
    setSaving(false);
    if (error) {
      toast.error(error.code === "23505" ? "الرابط (slug) مستخدم لمنتج ثاني" : "تعذّر الحفظ");
      return;
    }
    toast.success("انحفظ المنتج");
    onDone();
  };

  const field =
    "h-10 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
  const margin = (Number(f.price) || 0) - (Number(f.cost_price) || 0);

  return (
    <form
      onSubmit={save}
      className="max-w-3xl space-y-4 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{product ? "تعديل منتج" : "منتج جديد"}</h2>
        <button
          type="button"
          onClick={onDone}
          className="p-1 text-muted-foreground"
          aria-label="إغلاق"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <Labeled label="اسم المنتج">
        <input className={field} value={f.name} onChange={set("name")} />
      </Labeled>
      <div className="grid gap-4 sm:grid-cols-2">
        <Labeled label="رابط المنتج (اختياري)">
          <input
            className={field}
            dir="ltr"
            value={f.slug}
            onChange={set("slug")}
            placeholder="r36s-console"
          />
        </Labeled>
        <Labeled label="التصنيف">
          <select
            className={field}
            value={f.category_id}
            onChange={(e) => setF((prev) => ({ ...prev, category_id: e.target.value }))}
          >
            <option value="">بدون تصنيف</option>
            {categoryTree.map((c) => (
              <optgroup key={c.id} label={c.name}>
                <option value={c.id}>{c.name} (الكل)</option>
                {c.children.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Labeled>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Labeled label="سعر البيع (ر.س)">
          <input className={field} inputMode="decimal" value={f.price} onChange={set("price")} />
        </Labeled>
        <Labeled label="السعر قبل الخصم (اختياري)">
          <input
            className={field}
            inputMode="decimal"
            value={f.compare_at_price}
            onChange={set("compare_at_price")}
          />
        </Labeled>
        <Labeled label="سعر الجملة من المورد">
          <input
            className={field}
            inputMode="decimal"
            value={f.cost_price}
            onChange={set("cost_price")}
          />
        </Labeled>
        <Labeled label="رسوم التوصيل على الزبون">
          <input
            className={field}
            inputMode="decimal"
            value={f.shipping_fee}
            onChange={set("shipping_fee")}
          />
        </Labeled>
        <Labeled label="المخزون">
          <input className={field} inputMode="numeric" value={f.stock} onChange={set("stock")} />
        </Labeled>
        <Labeled label="ترتيب الظهور">
          <input
            className={field}
            inputMode="numeric"
            value={f.sort_order}
            onChange={set("sort_order")}
          />
        </Labeled>
      </div>
      <p className={`text-sm font-bold ${margin >= 0 ? "text-success" : "text-destructive"}`}>
        ربح القطعة قبل الإعلان: {formatPrice(margin)}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Labeled label="المورد">
          <input className={field} value={f.supplier} onChange={set("supplier")} />
        </Labeled>
        <Labeled label="رمز المنتج عند المورد (SKU)">
          <input
            className={field}
            dir="ltr"
            value={f.supplier_sku}
            onChange={set("supplier_sku")}
          />
        </Labeled>
      </div>
      <Labeled label="الوصف">
        <textarea
          className={`${field} h-32 py-2`}
          value={f.description}
          onChange={set("description")}
        />
      </Labeled>

      <Labeled label="الصور">
        <div className="flex flex-wrap gap-2">
          {f.images.map((src, i) => (
            <div
              key={src}
              className="relative h-20 w-20 overflow-hidden rounded-lg border border-border"
            >
              <img src={safeImageUrl(src)} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setF((p) => ({ ...p, images: p.images.filter((_, j) => j !== i) }))}
                className="absolute top-0.5 left-0.5 rounded-full bg-black/60 p-0.5 text-white"
                aria-label="حذف الصورة"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border text-xs text-muted-foreground hover:border-accent">
            <ImagePlus className="h-5 w-5" />
            {uploading ? "رفع..." : "رفع"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => upload(e.target.files)}
            />
          </label>
        </div>
        <div className="mt-2 flex gap-2">
          <input
            className={field}
            dir="ltr"
            placeholder="أو الصق رابط صورة من المورد"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!/^https:\/\//.test(imageUrl)) return toast.error("الرابط لازم يبدأ بـ https://");
              setF((p) => ({ ...p, images: [...p.images, imageUrl.trim()] }));
              setImageUrl("");
            }}
          >
            إضافة
          </Button>
        </div>
      </Labeled>
      <Labeled label="فيديو المنتج (بيظهر بدل الصور)">
        <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          className="mb-2 block w-full text-sm"
          disabled={uploading}
          onChange={(e) => uploadVideo(e.target.files?.[0])}
        />
        <input
          className={field}
          dir="ltr"
          value={f.video_url}
          onChange={set("video_url")}
          placeholder="https://..."
        />
      </Labeled>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={f.is_active}
          onChange={(e) => setF((p) => ({ ...p, is_active: e.target.checked }))}
        />
        ظاهر في المتجر
      </label>
      <div className="flex gap-2">
        <Button type="submit" variant="hero" disabled={saving || uploading}>
          {saving ? "جاري الحفظ..." : "حفظ"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-bold">{label}</div>
      {children}
    </div>
  );
}
