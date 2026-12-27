import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type StoreProduct = Tables<"store_products">;

/** Columns visitors can read: the cost and supplier fields are owner-only. */
export const PUBLIC_PRODUCT_COLUMNS =
  "id,slug,name,description,category,category_id,images,video_url,price,compare_at_price,shipping_fee,stock,is_active,sort_order,created_at,updated_at";
export type PublicStoreProduct = Omit<StoreProduct, "cost_price" | "supplier" | "supplier_sku">;
export type StoreOrder = Tables<"store_orders">;
export type StoreCategory = Tables<"store_categories">;

export interface CategoryNode extends StoreCategory {
  children: StoreCategory[];
}

/** Active categories as a tree (top level, each with its subcategories). */
export function buildCategoryTree(all: StoreCategory[]): CategoryNode[] {
  const byOrder = (a: StoreCategory, b: StoreCategory) =>
    a.sort_order - b.sort_order || a.name.localeCompare(b.name, "ar");
  return all
    .filter((c) => !c.parent_id)
    .sort(byOrder)
    .map((c) => ({ ...c, children: all.filter((x) => x.parent_id === c.id).sort(byOrder) }));
}

/** A category's id plus the ids of its subcategories, for filtering products. */
export function categoryIdsWithChildren(all: StoreCategory[], id: string) {
  return [id, ...all.filter((c) => c.parent_id === id).map((c) => c.id)];
}

export function useStoreCategories() {
  return useQuery({
    queryKey: ["store-categories"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order")
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}

export const STORE_NAME = import.meta.env.VITE_STORE_NAME || "سرعات";
/** WhatsApp number in international format without "+", e.g. 9665XXXXXXXX. */
export const STORE_WHATSAPP = (import.meta.env.VITE_STORE_WHATSAPP || "").replace(/[^0-9]/g, "");

export type Country = "SA" | "AE";

export const COUNTRIES: Record<
  Country,
  { label: string; currency: string; currencyLabel: string; phoneHint: string }
> = {
  SA: { label: "السعودية", currency: "SAR", currencyLabel: "ر.س", phoneHint: "05XXXXXXXX" },
  AE: { label: "الإمارات", currency: "AED", currencyLabel: "د.إ", phoneHint: "05XXXXXXXX" },
};

/** The only country new orders are accepted from: supplier SKUs are UAE stock. */
export const STORE_COUNTRY: Country = "AE";

/** Prices are stored in SAR. UAE customers pay in AED at the fixed peg (3.6725 / 3.75). */
export const AED_PER_SAR = 0.9793;

/** Selling price in the customer's currency; must match place_store_order in the database. */
export function localPrice(sar: number | string | null | undefined, country: Country) {
  const n = Number(sar ?? 0);
  return country === "AE" ? Math.ceil(Math.round(n * AED_PER_SAR * 1e6) / 1e6) : n;
}

/** A stored cost in AED, to the fils. Costs are not rounded up like selling prices. */
export function costInAed(sar: number | string | null | undefined) {
  return Math.round(Number(sar ?? 0) * AED_PER_SAR * 100) / 100;
}

/**
 * AED amount typed by the admin, as the SAR value to store. Rounded down so that
 * localPrice() gives back the same whole dirham amount.
 */
export function sarFromAed(aed: number) {
  return Math.floor((aed / AED_PER_SAR) * 100) / 100;
}

export function formatPrice(
  value: number | string | null | undefined,
  country: Country = STORE_COUNTRY,
) {
  const n = Number(value ?? 0);
  const label = COUNTRIES[country].currencyLabel;
  return `${n.toLocaleString("ar-SA-u-nu-latn", { maximumFractionDigits: 2 })} ${label}`;
}

/** A stored (SAR) selling price, formatted as the customer pays it. */
export function displayPrice(sar: number | string | null | undefined) {
  return formatPrice(localPrice(sar, STORE_COUNTRY));
}

/** Only https image links are rendered; anything else is dropped. */
export function safeImageUrl(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  try {
    const url = new URL(src);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function discountPercent(p: Pick<StoreProduct, "price" | "compare_at_price">) {
  const was = Number(p.compare_at_price ?? 0);
  const now = Number(p.price);
  if (!was || was <= now) return 0;
  return Math.round(((was - now) / was) * 100);
}

export function isValidPhone(phone: string, country: Country) {
  const digits = phone.replace(/[^0-9+]/g, "");
  const code = country === "SA" ? "966" : "971";
  return new RegExp(`^(\\+?${code}|0)?5[0-9]{8}$`).test(digits);
}

export const ORDER_ERRORS: Record<string, string> = {
  invalid_name: "اكتب اسمك الكامل",
  invalid_country: "اختر الدولة",
  invalid_phone: "رقم الجوال غير صحيح",
  invalid_address: "اكتب المدينة والعنوان بالتفصيل",
  invalid_items: "السلة فارغة",
  invalid_quantity: "الكمية غير صحيحة",
  product_unavailable: "أحد المنتجات لم يعد متوفراً",
  out_of_stock: "الكمية المطلوبة غير متوفرة حالياً",
  too_many_orders: "استلمنا طلباتك، انتظر قليلاً قبل طلب جديد",
};

export function orderErrorMessage(message: string | undefined) {
  if (!message) return "تعذّر إرسال الطلب، حاول مرة أخرى";
  const key = Object.keys(ORDER_ERRORS).find((k) => message.includes(k));
  return key ? ORDER_ERRORS[key] : "تعذّر إرسال الطلب، حاول مرة أخرى";
}

// ---------------- Cart (localStorage) ----------------

export interface CartLine {
  productId: string;
  slug: string;
  name: string;
  image: string | null;
  price: number;
  quantity: number;
}

const CART_KEY = "store_cart_v1";
const listeners = new Set<() => void>();
let cache: CartLine[] | null = null;

function read(): CartLine[] {
  if (cache) return cache;
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    cache = raw ? (JSON.parse(raw) as CartLine[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(lines: CartLine[]) {
  cache = lines;
  try {
    window.localStorage.setItem(CART_KEY, JSON.stringify(lines));
  } catch {
    // storage unavailable (private mode): the cart still works for this visit
  }
  listeners.forEach((l) => l());
}

const EMPTY: CartLine[] = [];

export function useCart() {
  const lines = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => EMPTY,
  );
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  return { lines, count, subtotal };
}

export const cart = {
  add(p: PublicStoreProduct, quantity = 1) {
    const lines = [...read()];
    const i = lines.findIndex((l) => l.productId === p.id);
    if (i >= 0) {
      lines[i] = { ...lines[i], quantity: Math.min(10, lines[i].quantity + quantity) };
    } else {
      lines.push({
        productId: p.id,
        slug: p.slug,
        name: p.name,
        image: p.images?.[0] ?? null,
        price: Number(p.price),
        quantity: Math.min(10, quantity),
      });
    }
    write(lines);
  },
  setQuantity(productId: string, quantity: number) {
    const q = Math.max(0, Math.min(10, quantity));
    write(
      read().flatMap((l) => (l.productId === productId ? (q ? [{ ...l, quantity: q }] : []) : [l])),
    );
  },
  remove(productId: string) {
    write(read().filter((l) => l.productId !== productId));
  },
  clear() {
    write([]);
  },
};

// ---------------- Ad pixels ----------------

type PixelWindow = Window & {
  fbq?: (...args: unknown[]) => void;
  ttq?: { track: (event: string, data?: Record<string, unknown>) => void };
  snaptr?: (...args: unknown[]) => void;
};

export function trackEvent(
  event: "AddToCart" | "InitiateCheckout" | "Purchase",
  data: { value?: number; currency?: string } = {},
) {
  if (typeof window === "undefined") return;
  const w = window as PixelWindow;
  try {
    w.fbq?.("track", event, data);
    const tt = {
      AddToCart: "AddToCart",
      InitiateCheckout: "InitiateCheckout",
      Purchase: "CompletePayment",
    }[event];
    w.ttq?.track(tt, data);
    const sc = { AddToCart: "ADD_CART", InitiateCheckout: "START_CHECKOUT", Purchase: "PURCHASE" }[
      event
    ];
    w.snaptr?.("track", sc, { price: data.value, currency: data.currency });
  } catch {
    // a blocked pixel must never break the store
  }
}
