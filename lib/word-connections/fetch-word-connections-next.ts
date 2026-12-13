import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  wordConnectionsNextResponseSchema,
  type WordConnectionsNextResponse,
} from "@/lib/api/word-connections";

import { WORD_CONNECTIONS_NEXT_QUERY_KEY } from "@/lib/query-keys";

export { WORD_CONNECTIONS_NEXT_QUERY_KEY };

export const WORD_CONNECTIONS_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "RATE_LIMITED",
  "PUZZLE_UNAVAILABLE",
  "INVALID_PAYLOAD",
  "INTERNAL_ERROR",
] as const;

export type WordConnectionsFetchErrorCode =
  (typeof WORD_CONNECTIONS_FETCH_ERROR_CODES)[number];

export function isRetryableWordConnectionsFetchErrorCode(
  code: WordConnectionsFetchErrorCode,
): boolean {
  return code === "NETWORK_ERROR" || code === "INTERNAL_ERROR";
}

export class WordConnectionsFetchError extends Error {
  constructor(
    readonly code: WordConnectionsFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "WordConnectionsFetchError";
  }
}

const WORD_CONNECTIONS_FETCH_MESSAGES: Readonly<
  Record<WordConnectionsFetchErrorCode, string>
> = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  RATE_LIMITED: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  PUZZLE_UNAVAILABLE: "لا توجد ألغاز ربط لغوي متاحة الآن. حاول لاحقًا.",
  INVALID_PAYLOAD: "تعذّر قراءة معرّف اللغز.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
};

export function getWordConnectionsFetchMessage(
  code: WordConnectionsFetchErrorCode,
): string {
  return WORD_CONNECTIONS_FETCH_MESSAGES[code];
}

function resolveFetchErrorCode(code: string | null): WordConnectionsFetchErrorCode {
  return code !== null &&
    (WORD_CONNECTIONS_FETCH_ERROR_CODES as readonly string[]).includes(code)
    ? (code as WordConnectionsFetchErrorCode)
    : "INTERNAL_ERROR";
}

export interface FetchWordConnectionsNextOptions {
  readonly excludeId?: string | null;
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

export async function fetchWordConnectionsNext({
  excludeId = null,
  requestUrl,
  fetchImplementation = fetch,
}: FetchWordConnectionsNextOptions = {}): Promise<WordConnectionsNextResponse> {
  const url =
    requestUrl ??
    (excludeId !== null
      ? `/api/games/word-connections/next?exclude=${encodeURIComponent(excludeId)}`
      : "/api/games/word-connections/next");

  let response: Response;
  try {
    response = await fetchImplementation(url);
  } catch {
    throw new WordConnectionsFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new WordConnectionsFetchError(
      "INTERNAL_ERROR",
      "استجابة غير صالحة من الخادم.",
    );
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    throw new WordConnectionsFetchError(
      resolveFetchErrorCode(parsedError.success ? parsedError.data.error.code : null),
      parsedError.success ? parsedError.data.error.message : "تعذّر تحميل اللغز.",
    );
  }

  const parsed = wordConnectionsNextResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new WordConnectionsFetchError("INTERNAL_ERROR", "بيانات اللغز غير صالحة.");
  }

  return parsed.data;
}
