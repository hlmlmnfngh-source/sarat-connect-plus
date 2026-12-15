// Minimal Lahza API client (https://api-docs.lahza.io).
// Amounts are in the currency's smallest unit (cents for USD), sent as strings.

const LAHZA_API = "https://api.lahza.io";

export type LahzaTransaction = {
  id?: number | string;
  status?: string;
  reference?: string;
  amount?: number | string;
  requested_amount?: number | string;
  currency?: string;
  gateway_response?: string;
  paid_at?: string;
};

export function lahzaReference(orderId: string) {
  return `SRT-${orderId}`;
}

export function toMinorUnits(amount: number) {
  return Math.round(amount * 100);
}

// deno-lint-ignore no-explicit-any
export async function lahzaRequest<T = any>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const key = Deno.env.get("LAHZA_SECRET_KEY");
  if (!key) throw new Error("Lahza is not configured");

  const res = await fetch(`${LAHZA_API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  // deno-lint-ignore no-explicit-any
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    // fall through to the error below
  }
  if (!res.ok || !json || json.status !== true) {
    const message = typeof json?.message === "string" ? json.message : `HTTP ${res.status}`;
    throw new Error(`Lahza request failed: ${message}`);
  }
  return json.data as T;
}

export function verifyLahzaTransaction(reference: string) {
  return lahzaRequest<LahzaTransaction>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}
