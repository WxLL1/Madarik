/**
 * Pure rules for the account lifecycle controls on /profile (E6.3): the typed
 * confirmation required before irreversible deletion, and the Arabic copy for
 * the outcome of each Better Auth call. No React here.
 */

/** The phrase a player must type to confirm permanent account deletion. */
export const DELETE_ACCOUNT_CONFIRMATION_PHRASE = "احذف حسابي";

/**
 * True only when the typed text equals the phrase after trimming and
 * collapsing whitespace; deliberately strict (no Arabic letter folding) so a
 * stray autocorrect cannot confirm a destructive action.
 */
export function isDeleteConfirmationValid(input: string): boolean {
  return (
    input.normalize("NFC").trim().replace(/\s+/g, " ") ===
    DELETE_ACCOUNT_CONFIRMATION_PHRASE
  );
}

export const ACCOUNT_LIFECYCLE_MESSAGES = {
  revokeOthersSuccess: "تم تسجيل الخروج من جميع أجهزتك الأخرى. تبقى هذه الجلسة مفعّلة.",
  revokeOthersFailure: "تعذّر تسجيل الخروج من الأجهزة الأخرى. أعد المحاولة بعد قليل.",
  deleteSuccess: "تم حذف حسابك وبياناتك نهائيًا.",
  deleteFailure: "تعذّر حذف الحساب الآن. أعد المحاولة بعد قليل.",
  deleteNeedsFreshSignIn:
    "لأسباب أمنية، يتطلّب حذف الحساب تسجيل دخول حديثًا. سجّل الخروج ثم الدخول من جديد وأعد المحاولة.",
  exportFailure: "تعذّر تنزيل بياناتك الآن. أعد المحاولة بعد قليل.",
} as const;
