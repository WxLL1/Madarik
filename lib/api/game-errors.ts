import { z } from "zod";

/**
 * Typed errors for the game service routes (P2.3), mirroring the daily route's
 * shape: `{ error: { code, message } }` with an Arabic MSA message. The codes
 * mirror the stable error prefixes raised by the progression SQL functions
 * (P2.2); anything unrecognized degrades to INTERNAL_ERROR.
 */
export const gameErrorCodeSchema = z.enum([
  "UNAUTHORIZED",
  "INVALID_PAYLOAD",
  "INVALID_RESULT",
  "IMPORT_NOT_ELIGIBLE",
  "QUESTION_NOT_ISSUED",
  "SOLUTION_MISMATCH",
  "SUDOKU_ALREADY_SUBMITTED",
  "ADAPTIVE_LOCKED",
  "DAILY_RUN_LIMIT",
  "DAILY_RESULT_EXISTS",
  "ACTIVE_RUN_EXISTS",
  "RUN_NOT_FOUND",
  "RUN_NOT_OPEN",
  "ALREADY_ANSWERED",
  "TIER_MISMATCH",
  "WINDOW_CLOSED",
  "RATE_LIMITED",
  "PUZZLE_UNAVAILABLE",
  "CLAIM_EXPIRED",
  "CLAIM_ALREADY_USED",
  "CHALLENGE_NOT_FOUND",
  "CHALLENGE_EXPIRED",
  "LEAGUE_NOT_FOUND",
  "LEAGUE_FULL",
  "LEAGUE_USER_LIMIT",
  "LEAGUE_FORBIDDEN",
  "PUSH_UNCONFIGURED",
  "INTERNAL_ERROR",
]);

export type GameErrorCode = z.infer<typeof gameErrorCodeSchema>;

export const gameErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: gameErrorCodeSchema,
    message: z.string().min(1),
    /** Extra data for specific errors, e.g. the remaining sudoku solves. */
    details: z.record(z.string(), z.number()).optional(),
  }),
});

export type GameErrorResponse = z.infer<typeof gameErrorResponseSchema>;

const errorDefinitions = {
  UNAUTHORIZED: {
    status: 401,
    message: "هذه العملية تتطلب تسجيل الدخول.",
  },
  INVALID_PAYLOAD: {
    status: 400,
    message: "بيانات غير صالحة. حدّث الصفحة وحاول مرة أخرى.",
  },
  INVALID_RESULT: {
    status: 400,
    message: "تعذّر تسجيل النتيجة. حدّث الصفحة وحاول مرة أخرى.",
  },
  QUESTION_NOT_ISSUED: {
    status: 400,
    message: "سؤال غير معروف في هذه التشغيلة.",
  },
  SOLUTION_MISMATCH: {
    status: 400,
    message: "الحل المُرسل غير مطابق للحل الصحيح.",
  },
  SUDOKU_ALREADY_SUBMITTED: {
    status: 409,
    message: "تم تسجيل هذا اللغز بالفعل. ابدأ لغزًا جديدًا للمتابعة.",
  },
  ADAPTIVE_LOCKED: {
    status: 403,
    message: "هذا المستوى مقفل بعد. أكمل متطلبات فتحه أولًا.",
  },
  DAILY_RUN_LIMIT: {
    status: 403,
    message: "وصلت إلى حدّ التشغيلات اليومي (12 تشغيلة). عد غدًا.",
  },
  DAILY_RESULT_EXISTS: {
    status: 409,
    message: "سجّلت لغز اليوم بالفعل. عد غدًا للتحدي الجديد.",
  },
  IMPORT_NOT_ELIGIBLE: {
    status: 409,
    message: "لا يمكن الاستيراد: حسابك يحتوي تقدّمًا محفوظًا بالفعل.",
  },
  RUN_NOT_FOUND: {
    status: 404,
    message: "لم يتم العثور على التشغيلة.",
  },
  RUN_NOT_OPEN: {
    status: 409,
    message: "انتهت هذه التشغيلة بالفعل.",
  },
  ACTIVE_RUN_EXISTS: {
    status: 409,
    message: "لديك جولة نشطة بالفعل. أكملها أولًا.",
  },
  ALREADY_ANSWERED: {
    status: 409,
    message: "أجبت عن هذا السؤال بالفعل.",
  },
  TIER_MISMATCH: {
    status: 409,
    message: "سؤال من مستوى لا يطابق كومبو الحالي.",
  },
  WINDOW_CLOSED: {
    status: 410,
    message: "انتهى وقت التشغيلة (90 ثانية).",
  },
  RATE_LIMITED: {
    status: 429,
    message: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  },
  PUZZLE_UNAVAILABLE: {
    status: 502,
    message: "لا توجد ألغاز متاحة الآن. حاول لاحقًا.",
  },
  CLAIM_EXPIRED: {
    status: 410,
    message: "انتهت صلاحية حفظ هذه الجولة (15 دقيقة). يمكنك بدء جولة جديدة.",
  },
  CLAIM_ALREADY_USED: {
    status: 409,
    message: "تم حفظ هذه الجولة مسبقًا.",
  },
  CHALLENGE_NOT_FOUND: {
    status: 404,
    message: "رابط التحدّي غير موجود أو غير صحيح.",
  },
  CHALLENGE_EXPIRED: {
    status: 410,
    message: "انتهت صلاحية رابط التحدّي (7 أيام). يمكنك بدء لغز جديد أو تحدّي أصدقائك.",
  },
  LEAGUE_NOT_FOUND: {
    status: 404,
    message: "لم يتم العثور على النادي أو رمز الدعوة غير صحيح.",
  },
  LEAGUE_FULL: {
    status: 409,
    message: "اكتمل الحدّ الأقصى لأعضاء هذا النادي (30 عضوًا).",
  },
  LEAGUE_USER_LIMIT: {
    status: 409,
    message: "بلغتَ الحدّ الأقصى للانضمام إلى الأندية (10 أندية).",
  },
  LEAGUE_FORBIDDEN: {
    status: 403,
    message: "لستَ عضوًا في هذا النادي.",
  },
  PUSH_UNCONFIGURED: {
    status: 503,
    message: "خدمة التنبيهات غير مهيّأة على هذا الخادم حاليًا.",
  },
  INTERNAL_ERROR: {
    status: 500,
    message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
  },
} as const satisfies Record<GameErrorCode, { status: number; message: string }>;

const noStoreHeaders = {
  "Cache-Control": "no-store",
} as const;

export function createGameErrorResponse(
  code: GameErrorCode,
  details?: Record<string, number>,
  additionalHeaders?: HeadersInit,
): Response {
  const definition = errorDefinitions[code];
  const body: GameErrorResponse = {
    error: {
      code,
      message: definition.message,
      ...(details === undefined ? {} : { details }),
    },
  };

  const headers = new Headers(additionalHeaders);
  headers.set("Cache-Control", noStoreHeaders["Cache-Control"]);
  if (code === "RATE_LIMITED" && !headers.has("Retry-After")) {
    headers.set("Retry-After", "60");
  }

  return Response.json(body, {
    status: definition.status,
    headers,
  });
}

export function createRateLimitErrorResponse(retryAfterSeconds: number): Response {
  const clamped = Math.max(1, Math.ceil(retryAfterSeconds));
  return createGameErrorResponse("RATE_LIMITED", undefined, {
    "Retry-After": String(clamped),
  });
}

export function createGameSuccessResponse(payload: unknown): Response {
  return Response.json(payload, { headers: noStoreHeaders });
}

/**
 * The error prefixes the progression SQL functions raise (P2.2). The mapping
 * is a pure function so the contract is testable without a database.
 */
const rpcErrorCodes: Readonly<Record<string, GameErrorCode>> = {
  INVALID_RESULT: "INVALID_RESULT",
  INVALID_PAYLOAD: "INVALID_PAYLOAD",
  IMPORT_NOT_ELIGIBLE: "IMPORT_NOT_ELIGIBLE",
  SUDOKU_ALREADY_SUBMITTED: "SUDOKU_ALREADY_SUBMITTED",
  ADAPTIVE_LOCKED: "ADAPTIVE_LOCKED",
  DAILY_RESULT_EXISTS: "DAILY_RESULT_EXISTS",
  DAILY_RUN_LIMIT: "DAILY_RUN_LIMIT",
  PUZZLE_UNAVAILABLE: "PUZZLE_UNAVAILABLE",
  ACTIVE_RUN_EXISTS: "ACTIVE_RUN_EXISTS",
  RUN_NOT_FOUND: "RUN_NOT_FOUND",
  RUN_NOT_OPEN: "RUN_NOT_OPEN",
  WINDOW_CLOSED: "WINDOW_CLOSED",
  QUESTION_NOT_ISSUED: "QUESTION_NOT_ISSUED",
  ALREADY_ANSWERED: "ALREADY_ANSWERED",
  TIER_MISMATCH: "TIER_MISMATCH",
  LEAGUE_NOT_FOUND: "LEAGUE_NOT_FOUND",
  LEAGUE_FULL: "LEAGUE_FULL",
  LEAGUE_USER_LIMIT: "LEAGUE_USER_LIMIT",
  LEAGUE_FORBIDDEN: "LEAGUE_FORBIDDEN",
};

export function resolveRpcErrorCode(message: string): GameErrorCode {
  for (const [prefix, code] of Object.entries(rpcErrorCodes)) {
    if (message.startsWith(prefix)) {
      return code;
    }
  }
  return "INTERNAL_ERROR";
}

/** Maps a failed rpc call into the typed error response. */
export function mapRpcErrorResponse(error: { message: string }): Response {
  return createGameErrorResponse(resolveRpcErrorCode(error.message));
}
