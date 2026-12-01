import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import type { GamePostErrorCode } from "@/lib/api/game-post";
import { sudokuNextResponseSchema, type SudokuNextResponse } from "@/lib/api/sudoku";
import type { SudokuSize } from "@/lib/game/sudoku";

/**
 * Client-side reasons a Sudoku puzzle load can fail. Mirrors the route error
 * codes (lib/api/game-errors) plus network failures before reaching the API.
 */
export const SUDOKU_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "ADAPTIVE_LOCKED",
  "RATE_LIMITED",
  "PUZZLE_UNAVAILABLE",
  "INVALID_PAYLOAD",
  "INTERNAL_ERROR",
] as const;

export type SudokuFetchErrorCode = (typeof SUDOKU_FETCH_ERROR_CODES)[number];

/** Only transient transport/server failures should auto-retry. */
export function isRetryableSudokuFetchErrorCode(code: SudokuFetchErrorCode): boolean {
  return code === "NETWORK_ERROR" || code === "INTERNAL_ERROR";
}

/**
 * Errors indicating the active challenge_token cannot succeed on retry
 * (already recorded or expired/invalid), so the UI should prompt for a fresh
 * puzzle instead of retrying the same submit request.
 */
export function isStaleSudokuChallengeErrorCode(code: GamePostErrorCode): boolean {
  return code === "SUDOKU_ALREADY_SUBMITTED" || code === "INVALID_PAYLOAD";
}

export class SudokuFetchError extends Error {
  constructor(
    readonly code: SudokuFetchErrorCode,
    message: string,
    readonly remainingToNext?: number,
  ) {
    super(message);
    this.name = "SudokuFetchError";
  }
}

export function formatRemainingSolvesPhrase(count: number): string {
  if (count <= 1) {
    return "حلّ واحد";
  }
  if (count === 2) {
    return "حلّان";
  }
  if (count <= 10) {
    return `${count} حلول`;
  }
  return `${count} حلًّا`;
}

const SUDOKU_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  ADAPTIVE_LOCKED: "هذا الحجم مقفل بعد. أكمل متطلبات فتحه أولًا.",
  RATE_LIMITED: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  PUZZLE_UNAVAILABLE: "لا توجد ألغاز سودوكو متاحة الآن. حاول لاحقًا.",
  INVALID_PAYLOAD: "حجم الشبكة المطلوب غير صالح.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<SudokuFetchErrorCode, string>;

export function getSudokuFetchMessage(
  code: SudokuFetchErrorCode,
  remainingToNext?: number,
): string {
  if (
    code === "ADAPTIVE_LOCKED" &&
    remainingToNext !== undefined &&
    remainingToNext > 0
  ) {
    return `هذا الحجم مقفل بعد. يتبقّى ${formatRemainingSolvesPhrase(remainingToNext)} لفتحه.`;
  }
  return SUDOKU_FETCH_MESSAGES[code];
}

function resolveSudokuErrorCode(code: string | null): SudokuFetchErrorCode {
  return code !== null && (SUDOKU_FETCH_ERROR_CODES as readonly string[]).includes(code)
    ? (code as SudokuFetchErrorCode)
    : "INTERNAL_ERROR";
}

export interface FetchSudokuNextOptions {
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches an on-demand generated puzzle of the requested size (bound to a
 * signed challenge_token, without its solution) and the server-derived unlock
 * summary.
 */
export async function fetchSudokuNext(
  size: SudokuSize,
  {
    requestUrl = "/api/games/sudoku/next",
    fetchImplementation = fetch,
  }: FetchSudokuNextOptions = {},
): Promise<SudokuNextResponse> {
  const search = new URLSearchParams({ size: String(size) });

  let response: Response;
  try {
    response = await fetchImplementation(`${requestUrl}?${search.toString()}`);
  } catch {
    throw new SudokuFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new SudokuFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const rawCode = parsedError.success ? parsedError.data.error.code : null;
    const code = resolveSudokuErrorCode(rawCode);
    const remainingToNext = parsedError.success
      ? parsedError.data.error.details?.remainingToNext
      : undefined;

    throw new SudokuFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
      remainingToNext,
    );
  }

  const parsedPayload = sudokuNextResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new SudokuFetchError("INTERNAL_ERROR", "بيانات اللغز غير صالحة.");
  }

  return parsedPayload.data;
}
