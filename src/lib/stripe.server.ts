// Minimal Stripe REST helper. The Worker SSR runtime has no Node host, so we
// talk to Stripe over fetch instead of pulling in the Node SDK.
function encode(prefix: string, value: unknown, out: URLSearchParams) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((v, i) => encode(`${prefix}[${i}]`, v, out));
  } else if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      encode(`${prefix}[${k}]`, v, out);
    }
  } else {
    out.set(prefix, String(value));
  }
}

export function toForm(payload: Record<string, unknown>) {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(payload)) encode(k, v, out);
  return out;
}

export async function stripeRequest<T>(
  path: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) throw new Error("Stripe is not configured.");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: payload ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "Stripe-Version": "2025-08-27.basil",
      ...(payload ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(payload ? { body: toForm(payload).toString() } : {}),
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    console.error("Stripe API error", path, json?.error);
    throw new Error(json?.error?.message ?? "Stripe request failed.");
  }
  return json;
}

/**
 * Stripe API v2 (JSON bodies). Accounts v2 is still a preview API, so it must
 * be called with a `.preview` version; v1 calls keep the basil version above.
 * New Connect platforms cannot create v1 accounts any more.
 */
export const STRIPE_V2_VERSION = "2025-08-27.preview";

export async function stripeV2Request<T>(
  method: "GET" | "POST",
  path: string,
  body?: Record<string, unknown>,
): Promise<T> {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) throw new Error("Stripe is not configured.");
  const res = await fetch(`https://api.stripe.com/v2/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Stripe-Version": STRIPE_V2_VERSION,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    console.error("Stripe v2 API error", path, json?.error);
    throw new Error(json?.error?.message ?? "Stripe request failed.");
  }
  return json;
}
