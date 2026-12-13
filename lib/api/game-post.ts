import { z } from "zod";

import {
  gameErrorCodeSchema,
  gameErrorResponseSchema,
  type GameErrorCode,
} from "./game-errors";

/** The client-side reasons a game POST can fail, including the network
 *  failure that never reaches the server contract. */
export const GAME_POST_ERROR_CODES = [
  "NETWORK_ERROR",
  ...gameErrorCodeSchema.options,
] as const;

export type GamePostErrorCode = (typeof GAME_POST_ERROR_CODES)[number];

/** Fixed Modern Standard Arabic copy per code; API messages stay API-facing. */
const GAME_POST_MESSAGES: Record<GamePostErrorCode, string> = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  UNAUTHORIZED: "انتهت الجلسة. سجّل الدخول مرة أخرى.",
  INVALID_PAYLOAD: "بيانات غير صالحة. حدّث الصفحة وحاول مرة أخرى.",
  INVALID_RESULT: "تعذّر تسجيل النتيجة. حدّث الصفحة وحاول مرة أخرى.",
  IMPORT_NOT_ELIGIBLE: "لا يمكن الاستيراد: حسابك يحتوي تقدّمًا محفوظًا بالفعل.",
  QUESTION_NOT_ISSUED: "سؤال غير معروف في هذه التشغيلة.",
  SOLUTION_MISMATCH: "الحل المُرسل غير مطابق للحل الصحيح.",
  SUDOKU_ALREADY_SUBMITTED: "تم تسجيل هذا اللغز بالفعل. ابدأ لغزًا جديدًا للمتابعة.",
  ADAPTIVE_LOCKED: "هذا المستوى مقفل بعد. أكمل متطلبات فتحه أولًا.",
  DAILY_RUN_LIMIT: "وصلت إلى حدّ التشغيلات اليومي (12 تشغيلة). عد غدًا.",
  DAILY_RESULT_EXISTS: "سجّلت لغز اليوم بالفعل. عد غدًا للتحدي الجديد.",
  ACTIVE_RUN_EXISTS: "لديك جولة نشطة بالفعل. أكملها أولًا.",
  RUN_NOT_FOUND: "لم يتم العثور على التشغيلة.",
  RUN_NOT_OPEN: "انتهت هذه التشغيلة بالفعل.",
  ALREADY_ANSWERED: "أجبت عن هذا السؤال بالفعل.",
  TIER_MISMATCH: "سؤال من مستوى لا يطابق كومبو الحالي.",
  WINDOW_CLOSED: "انتهى وقت التشغيلة (90 ثانية).",
  RATE_LIMITED: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  PUZZLE_UNAVAILABLE: "لا توجد ألغاز متاحة الآن. حاول لاحقًا.",
  CLAIM_EXPIRED: "انتهت صلاحية حفظ هذه الجولة (15 دقيقة). يمكنك بدء جولة جديدة.",
  CLAIM_ALREADY_USED: "تم حفظ هذه الجولة مسبقًا.",
  CHALLENGE_NOT_FOUND: "رابط التحدّي غير موجود أو غير صحيح.",
  CHALLENGE_EXPIRED:
    "انتهت صلاحية رابط التحدّي (7 أيام). يمكنك بدء لغز جديد أو تحدّي أصدقائك.",
  LEAGUE_NOT_FOUND: "لم يتم العثور على النادي أو رمز الدعوة غير صحيح.",
  LEAGUE_FULL: "اكتمل الحدّ الأقصى لأعضاء هذا النادي (30 عضوًا).",
  LEAGUE_USER_LIMIT: "بلغتَ الحدّ الأقصى للانضمام إلى الأندية (10 أندية).",
  LEAGUE_FORBIDDEN: "لستَ عضوًا في هذا النادي.",
  PUSH_UNCONFIGURED: "خدمة التنبيهات غير مهيّأة على هذا الخادم حاليًا.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
};

export function getGamePostMessage(code: GamePostErrorCode): string {
  return GAME_POST_MESSAGES[code];
}

export class GamePostError extends Error {
  constructor(
    readonly code: GamePostErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GamePostError";
  }
}

/** Retryable failures are transport- and load-shaped; contract violations are
 *  stable facts (a retry would repeat them verbatim). */
export function isRetryableGamePostErrorCode(code: GamePostErrorCode): boolean {
  return (
    code === "NETWORK_ERROR" || code === "RATE_LIMITED" || code === "INTERNAL_ERROR"
  );
}

export interface PostGameJsonOptions {
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Posts a game-service request and validates both the error and the success
 * contract. Every failure is thrown as a typed GamePostError so the caller
 * renders an exact state instead of guessing.
 */
export async function postGameJson<T>(
  url: string,
  body: unknown,
  responseSchema: z.ZodType<T>,
  { fetchImplementation = fetch }: PostGameJsonOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetchImplementation(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GamePostError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    throw new GamePostError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(responseBody);
    const code: GameErrorCode = parsedError.success
      ? parsedError.data.error.code
      : "INTERNAL_ERROR";

    throw new GamePostError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const parsedResponse = responseSchema.safeParse(responseBody);
  if (!parsedResponse.success) {
    throw new GamePostError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  return parsedResponse.data;
}
