import { z } from "zod";

/**
 * Pure auth-form contracts (P1.5): Zod schemas for the sign-in/sign-up
 * inputs, the Arabic mapping of Better Auth error responses, and the safe
 * redirect resolver. No React here — components only display what these
 * produce (AGENTS.md §5: logic lives in lib/, testable and UI-free).
 */

const EMAIL_MESSAGE = "أدخل بريدًا إلكترونيًا صحيحًا.";
const PASSWORD_MIN = 8; // Better Auth's default minPasswordLength.

export const signInSchema = z.object({
  email: z.email(EMAIL_MESSAGE),
  // An existing password is whatever it is; length policy belongs to sign-up.
  password: z.string().min(1, "أدخل كلمة المرور."),
});

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "الاسم حرفان على الأقل.")
    .max(50, "الاسم 50 محرفًا كحد أقصى.")
    .refine(
      (value) => /[\u0621-\u064A]/.test(value),
      "الاسم يجب أن يكون بالعربية الفصحى.",
    ),
  email: z.email(EMAIL_MESSAGE),
  password: z
    .string()
    .min(PASSWORD_MIN, `كلمة المرور ${PASSWORD_MIN} محارف على الأقل.`)
    .max(128, "كلمة المرور 128 محرفًا كحد أقصى."),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;

/**
 * The Better Auth client error shape (`authClient.signIn.email`'s `error`):
 * a status code plus an optional error code. Rate limiting arrives as a
 * plain 429 with no code, so the mapping falls back on the status.
 */
export type AuthClientError = {
  code?: string | null;
  status?: number | null;
  message?: string | null;
};

const CODE_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "البريد الإلكتروني أو كلمة المرور غير صحيحين.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "هذا البريد الإلكتروني مسجَّل مسبقًا. جرّب تسجيل الدخول.",
  USER_ALREADY_EXISTS: "هذا البريد الإلكتروني مسجَّل مسبقًا. جرّب تسجيل الدخول.",
  PASSWORD_TOO_SHORT: "كلمة المرور 8 محارف على الأقل.",
  EMAIL_NOT_VERIFIED: "لم يتم توثيق البريد الإلكتروني بعد.",
  FAILED_TO_CREATE_USER: "تعذّر إنشاء الحساب الآن. أعد المحاولة بعد قليل.",
  FAILED_TO_CREATE_SESSION: "تعذّر بدء الجلسة الآن. أعد المحاولة بعد قليل.",
};

/**
 * Arabic message for a Better Auth client error. Unknown or empty errors get
 * an honest generic message — never the raw English text.
 */
export function describeAuthError(error?: AuthClientError | null): string {
  if (error?.code && CODE_MESSAGES[error.code]) {
    return CODE_MESSAGES[error.code];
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
