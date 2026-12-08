import { z } from "zod";

import {
  buildAuthHref,
  buildSignupRedirectHref,
  resolveSafeRedirect,
} from "@/lib/auth-links";

export { buildAuthHref, buildSignupRedirectHref, resolveSafeRedirect };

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

const FORBIDDEN_DISPLAY_NAME_CONTROL_OR_FORMAT = /[\p{Cf}\p{Cc}]/u;
const ALLOWED_DISPLAY_NAME_CHARS = /^[\u0621-\u063A\u0641-\u064A0-9 ]+$/;
const TWO_ARABIC_LETTERS = /(?:[\u0621-\u063A\u0641-\u064A].*){2}/;
const AUTO_PROVISIONED_PREFIX = "لاعب ";
const AUTO_PROVISIONED_PATTERN = /^لاعب [0-9]{4}$/;

export const displayNameSchema = z
  .string()
  .refine(
    (value) => !FORBIDDEN_DISPLAY_NAME_CONTROL_OR_FORMAT.test(value),
    "الاسم يحتوي على رموز تحكّم أو محارف مخفية غير مسموح بها.",
  )
  .transform((value) => value.normalize("NFC").trim().replace(/ +/g, " "))
  .refine((value) => value.length >= 2, "الاسم حرفان على الأقل.")
  .refine((value) => value.length <= 50, "الاسم 50 محرفًا كحد أقصى.")
  .refine(
    (value) => ALLOWED_DISPLAY_NAME_CHARS.test(value),
    "الاسم يجب أن يكون بالعربية الفصحى ويقتصر على الأحرف العربية والأرقام (0-9) والمسافات.",
  )
  .refine(
    (value) => TWO_ARABIC_LETTERS.test(value),
    "الاسم يجب أن يكون بالعربية الفصحى (حرفان عربيان على الأقل).",
  );

/** Returns true if a display name matches Madarik's auto-provisioned alias format. */
export function isAutoProvisionedDisplayName(name: string | null | undefined): boolean {
  return typeof name === "string" && AUTO_PROVISIONED_PATTERN.test(name.trim());
}

function computeShortUserSuffix(userId: string): string {
  let hash = 2166136261;
  for (let index = 0; index < userId.length; index++) {
    hash ^= userId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const code = 1000 + ((hash >>> 0) % 9000);
  return String(code);
}

/**
 * Resolves a guaranteed-valid MSA display name for newly created OAuth users:
 * preserves valid Arabic provider names (or strips standard tashkeel to salvage
 * them), and falls back to a clean deterministic Arabic alias otherwise.
 */
export function resolveProvisionedDisplayName(
  rawName: string | null | undefined,
  userId: string,
): string {
  if (typeof rawName === "string") {
    const direct = displayNameSchema.safeParse(rawName);
    if (direct.success) {
      return direct.data;
    }

    const stripped = rawName
      .normalize("NFC")
      .replace(/[\u064B-\u0652\u0670]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const salvaged = displayNameSchema.safeParse(stripped);
    if (salvaged.success) {
      return salvaged.data;
    }
  }

  return `${AUTO_PROVISIONED_PREFIX}${computeShortUserSuffix(userId)}`;
}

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
    "هذا البريد مسجَّل مسبقًا بطريقة دخول أخرى. سجّل الدخول بالمزوّد الأول أو اربط الحساب من ملفك الشخصي.",
  UNABLE_TO_LINK_ACCOUNT:
    "تعذّر ربط الحساب الآن. تأكّد من استخدام الحساب الصحيح ثم أعد المحاولة.",
  ACCOUNT_ALREADY_LINKED_TO_DIFFERENT_USER:
    "هذا الحساب الخارجي مرتبط بالفعل بحساب آخر في مدارك.",
  SOCIAL_ACCOUNT_ALREADY_LINKED: "هذا المزوّد مرتبط بحسابك بالفعل.",
  LINKED_ACCOUNT_ALREADY_EXISTS: "هذا المزوّد مرتبط بحسابك بالفعل.",
  EMAIL_DOES_NOT_MATCH:
    "البريد الإلكتروني في الحساب الخارجي لا يطابق بريد حسابك الحالي.",
  EMAIL_MISMATCH: "البريد الإلكتروني في الحساب الخارجي لا يطابق بريد حسابك الحالي.",
  EMAIL_NOT_FOUND:
    "لم يُوفّر مزوّد الدخول بريدًا إلكترونيًا صالحًا. فعّل مشاركة البريد ثم أعد المحاولة.",
  USER_EMAIL_NOT_FOUND:
    "لم يُوفّر مزوّد الدخول بريدًا إلكترونيًا صالحًا. فعّل مشاركة البريد ثم أعد المحاولة.",
  OAUTH_ACCESS_DENIED:
    "تم إلغاء عملية المصادقة من قِبل المزوّد. يمكنك المحاولة مجددًا أو اللعب زائرًا.",
  ACCESS_DENIED:
    "تم إلغاء عملية المصادقة من قِبل المزوّد. يمكنك المحاولة مجددًا أو اللعب زائرًا.",
  STATE_MISMATCH:
    "انتهت صلاحية جلسة المصادقة أو تعذّر التحقّق منها. أعد المحاولة من جديد.",
  STATE_INVALID:
    "انتهت صلاحية جلسة المصادقة أو تعذّر التحقّق منها. أعد المحاولة من جديد.",
  NO_CODE: "لم تكتمل استجابة المصادقة من المزوّد. أعد المحاولة من جديد.",
  INVALID_CODE: "انتهت صلاحية رمز المصادقة. أعد المحاولة من جديد.",
  NONCE_BINDING_MISSING: "تعذّر التحقّق من جلسة المصادقة. أعد المحاولة في نفس المتصفّح.",
  PROVIDER_NOT_FOUND: "مزوّد الدخول المطلوب غير متاح حاليًا.",
  OAUTH_PROVIDER_NOT_FOUND: "مزوّد الدخول المطلوب غير متاح حاليًا.",
  UNABLE_TO_GET_USER_INFO:
    "تعذّر استلام بيانات الحساب من المزوّد. أعد المحاولة بعد قليل.",
  FAILED_TO_GET_USER_INFO:
    "تعذّر استلام بيانات الحساب من المزوّد. أعد المحاولة بعد قليل.",
  SESSION_EXPIRED:
    "لأسباب أمنية، تتطلّب هذه العملية تسجيل دخول حديث. أعد تأكيد الدخول ثم حاول مجددًا.",
  SESSION_NOT_FRESH:
    "لأسباب أمنية، تتطلّب هذه العملية تسجيل دخول حديث. أعد تأكيد الدخول ثم حاول مجددًا.",
  INTERNAL_SERVER_ERROR: "حدث خطأ في الخادم. أعد المحاولة بعد قليل.",
  EMAIL_NOT_VERIFIED: "لم يتم توثيق البريد الإلكتروني بعد.",
  FAILED_TO_CREATE_USER: "تعذّر إنشاء الحساب الآن. أعد المحاولة بعد قليل.",
  FAILED_TO_CREATE_SESSION: "تعذّر بدء الجلسة الآن. أعد المحاولة بعد قليل.",
  FAILED_TO_DELETE_USER: "تعذّر حذف الحساب الآن. أعد المحاولة بعد قليل.",
};

/** Returns true when Better Auth requires a fresh re-authentication (deleteUser). */
export function isFreshSessionAuthError(error?: AuthClientError | null): boolean {
  const normalizedCode = error?.code?.trim().toUpperCase();
  return normalizedCode === "SESSION_EXPIRED" || normalizedCode === "SESSION_NOT_FRESH";
}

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
