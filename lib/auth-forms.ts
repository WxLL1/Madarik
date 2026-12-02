import { z } from "zod";

/**
 * Pure auth & profile-identity contracts: Zod schemas for the Arabic site
 * display name and IANA timezone, the Arabic mapping of Better Auth error
 * responses, and the safe redirect resolver. No React here — components only
 * display what these produce (AGENTS.md §5: logic lives in lib/, testable and
 * UI-free).
 */

export function isValidIanaTimezone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "الاسم حرفان على الأقل.")
  .max(50, "الاسم 50 محرفًا كحد أقصى.")
  .refine(
    (value) => /[\u0621-\u064A]/.test(value),
    "الاسم يجب أن يكون بالعربية الفصحى.",
  );

export const timezoneSchema = z
  .string()
  .trim()
  .min(1, "المنطقة الزمنية مطلوبة.")
  .max(100, "المنطقة الزمنية طويلة جدًا.")
  .refine(isValidIanaTimezone, "المنطقة الزمنية غير صالحة.");

export const profileUpdateSchema = z.strictObject({
  displayName: displayNameSchema,
  timezone: timezoneSchema.optional(),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

/**
 * Resolves the browser's current IANA timezone if valid, otherwise falls back
 * to `Asia/Riyadh` (PRD §5.6).
 */
export function resolveBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && isValidIanaTimezone(resolved)) {
      return resolved;
    }
  } catch {
    // Fall back safely on environments without Intl timezone support.
  }
  return "Asia/Riyadh";
}

/**
 * The Better Auth client error shape (`authClient.signIn.social`'s `error`):
 * a status code plus an optional error code. Rate limiting arrives as a
 * plain 429 with no code, so the mapping falls back on the status.
 */
export type AuthClientError = {
  code?: string | null;
  status?: number | null;
  message?: string | null;
};

const CODE_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "بيانات الدخول غير صحيحة.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "هذا البريد الإلكتروني مسجَّل مسبقًا. جرّب تسجيل الدخول.",
  USER_ALREADY_EXISTS: "هذا البريد الإلكتروني مسجَّل مسبقًا. جرّب تسجيل الدخول.",
  ACCOUNT_NOT_LINKED:
    "هذا البريد الإلكتروني مسجَّل بحساب غير مرتبط بهذه الطريقة. جرّب المزوّد الآخر.",
  UNABLE_TO_LINK_ACCOUNT: "تعذّر ربط الحساب الآن. أعد المحاولة بعد قليل.",
  EMAIL_DOES_NOT_MATCH: "البريد الإلكتروني لا يطابق الحساب الحالي.",
  OAUTH_ACCESS_DENIED: "تم إلغاء عملية المصادقة من قِبل المزوّد.",
  ACCESS_DENIED: "تم إلغاء عملية المصادقة من قِبل المزوّد.",
  STATE_MISMATCH: "انتهت صلاحية جلسة المصادقة. أعد المحاولة من جديد.",
  INTERNAL_SERVER_ERROR: "حدث خطأ في الخادم. أعد المحاولة بعد قليل.",
  EMAIL_NOT_VERIFIED: "لم يتم توثيق البريد الإلكتروني بعد.",
  FAILED_TO_CREATE_USER: "تعذّر إنشاء الحساب الآن. أعد المحاولة بعد قليل.",
  FAILED_TO_CREATE_SESSION: "تعذّر بدء الجلسة الآن. أعد المحاولة بعد قليل.",
};

/**
 * Arabic message for a Better Auth client or callback error. Unknown or empty
 * errors get an honest generic message — never the raw English text.
 */
export function describeAuthError(error?: AuthClientError | null): string {
  const normalizedCode = error?.code?.trim().toUpperCase();
  if (normalizedCode && CODE_MESSAGES[normalizedCode]) {
    return CODE_MESSAGES[normalizedCode];
  }

  if (error?.status === 429) {
    return "محاولات كثيرة جدًا. انتظر دقيقة ثم أعد المحاولة.";
  }

  if (error?.status === 401) {
    return CODE_MESSAGES.INVALID_EMAIL_OR_PASSWORD;
  }

  if ((error?.status ?? 0) >= 500) {
    return "حدث خطأ في الخادم. أعد المحاولة بعد قليل.";
  }

  return "تعذّر إكمال العملية. تحقق من الاتصال ثم أعد المحاولة.";
}

/**
 * Resolves a `?next=` value from the query string into an internal path, or
 * the fallback. Rejects protocol-relative URLs (`//host`), backslashes
 * (browsers read `/\host` as `//host`), and control characters — the classic
 * open-redirect escapes.
 */
export function resolveSafeRedirect(
  value: string | null | undefined,
  fallback = "/",
): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f]/.test(value)
  ) {
    return fallback;
  }

  return value;
}
