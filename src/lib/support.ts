import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const SUPPORT_CATEGORIES = [
  { value: "account", label: "الحساب وتسجيل الدخول" },
  { value: "verification", label: "توثيق الهوية" },
  { value: "payment", label: "الدفع والمحفظة" },
  { value: "order", label: "طلب أو مشروع" },
  { value: "technical", label: "مشكلة تقنية في الموقع" },
  { value: "other", label: "أخرى" },
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]["value"];
export type SupportStatus = "open" | "answered" | "closed";

export function categoryLabel(value: string) {
  return SUPPORT_CATEGORIES.find((c) => c.value === value)?.label ?? "أخرى";
}

export const SUPPORT_STATUS: Record<SupportStatus, { label: string; cls: string }> = {
  open: { label: "بانتظار رد الدعم", cls: "border-yellow-500/40 bg-yellow-500/10 text-yellow-700" },
  answered: { label: "تم الرد", cls: "border-green-500/40 bg-green-500/10 text-green-700" },
  closed: { label: "مغلقة", cls: "border-border bg-muted text-muted-foreground" },
};

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

/** True when the signed-in user is an admin or moderator. */
export function useIsStaff(userId: string | undefined) {
  const [isStaff, setIsStaff] = useState(false);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    let active = true;
    if (!userId) {
      setIsStaff(false);
      setChecked(true);
      return;
    }
    setChecked(false);
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .in("role", ["admin", "moderator"])
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setIsStaff(Boolean(data));
        setChecked(true);
      });
    return () => {
      active = false;
    };
  }, [userId]);
  return { isStaff, checked };
}
