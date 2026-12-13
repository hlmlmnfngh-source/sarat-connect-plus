/**
 * Turns Supabase / network errors into short Arabic messages for toasts.
 * Raw provider messages are English and often technical, so users saw text
 * like "mime type image/heic is not supported" with no idea what to do.
 */
export function toArabicError(
  error: unknown,
  fallback = "حدث خطأ غير متوقع، حاول مرة أخرى",
): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : typeof error === "string"
          ? error
          : "";
  const m = raw.toLowerCase();
  if (!m) return fallback;

  if (m.includes("mime type") || m.includes("invalid mime") || m.includes("not supported"))
    return "صيغة الملف غير مدعومة. استخدم صورة JPG أو PNG أو WEBP أو ملف PDF";
  if (
    m.includes("payload too large") ||
    m.includes("exceeded the maximum allowed size") ||
    m.includes("file size")
  )
    return "حجم الملف كبير. الحد الأقصى ١٠ ميجابايت";
  if (m.includes("token has expired") || m.includes("otp_expired") || m.includes("expired"))
    return "انتهت صلاحية الرمز. اطلب رمزاً جديداً";
  if (m.includes("invalid") && (m.includes("otp") || m.includes("token")))
    return "الرمز غير صحيح. تأكد منه أو اطلب رمزاً جديداً";
  if (
    m.includes("rate limit") ||
    m.includes("too many requests") ||
    m.includes("security purposes")
  )
    return "طلبات كثيرة خلال وقت قصير. انتظر دقيقة ثم حاول مجدداً";
  if (m.includes("signups not allowed") || m.includes("user not found"))
    return "لا يوجد حساب بهذا البريد";
  if (
    m.includes("row-level security") ||
    m.includes("permission denied") ||
    m.includes("not authorized")
  )
    return "ليس لديك صلاحية لهذه العملية";
  if (m.includes("jwt") || m.includes("not authenticated") || m.includes("session"))
    return "انتهت جلستك. سجّل الدخول مرة أخرى";
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("timeout"))
    return "تعذّر الاتصال. تحقق من الإنترنت وحاول مجدداً";

  // Messages already written in Arabic (e.g. from our Edge Functions) pass through.
  if (/[؀-ۿ]/.test(raw)) return raw;
  return fallback;
}

/**
 * supabase.functions.invoke reports any non-2xx answer as a generic
 * "Edge Function returned a non-2xx status code". Our functions put the real
 * (Arabic) reason in the JSON body, so read it from the response.
 */
export async function functionErrorMessage(error: unknown, fallback?: string): Promise<string> {
  const ctx = (error as { context?: unknown } | null)?.context;
  if (ctx && typeof (ctx as Response).json === "function") {
    try {
      const body = await (ctx as Response).clone().json();
      if (body && typeof body.error === "string") return toArabicError(body.error, fallback);
    } catch {
      // Not JSON: fall through to the generic mapping.
    }
  }
  return toArabicError(error, fallback);
}
