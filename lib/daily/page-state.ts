import type { DailyStateResponse } from "@/lib/api/daily-state";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { DailyPayload } from "@/lib/game/schemas";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import type { DailyFetchErrorCode } from "./fetch-daily";
import { getDailyFetchMessage } from "./fetch-daily";
import type { DailyStateFetchErrorCode } from "./fetch-daily-state";
import { getDailyStateFetchMessage } from "./fetch-daily-state";

export type DailyFetchStatus = "pending" | "error" | "success";
export type DailyServerStateStatus = "pending" | "error" | "success";

export interface DailyPageStateInput {
  /** The Riyadh date is a client-only snapshot; nothing renders before it. */
  readonly puzzleDate: CivilDate | null;
  /** The Better Auth session resolves asynchronously; nothing renders before
   *  it settles into guest or signed-in. */
  readonly authPending: boolean;
  readonly signedIn: boolean;
  /** The server state query (GET /api/games/daily/state); only meaningful
   *  while signed in — guests never issue it. */
  readonly serverStateStatus: DailyServerStateStatus;
  readonly serverStateErrorCode: DailyStateFetchErrorCode | null;
  readonly serverState: DailyStateResponse | null;
  /** The session attempt from the memory store: the guest's only source, and
   *  the signed-in user's fresher in-tab fallback. */
  readonly memoryRecord: MadarikDailyRecord | null;
  readonly fetchStatus: DailyFetchStatus;
  readonly fetchErrorCode?: DailyFetchErrorCode;
  readonly payload?: DailyPayload;
}

export type DailyPageState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "empty" }
  | {
      readonly kind: "already-played";
      readonly puzzleDate: CivilDate;
      readonly record: MadarikDailyRecord;
      readonly payload: DailyPayload | null;
    }
  | {
      readonly kind: "playable";
      readonly puzzleDate: CivilDate;
      readonly payload: DailyPayload;
      readonly record: MadarikDailyRecord | null;
    };

/** The stored server result becomes the record every surface already renders. */
export function dailyStateResultToRecord(
  result: NonNullable<DailyStateResponse["result"]>,
): MadarikDailyRecord {
  return {
    status: result.outcome === "win" ? "won" : "lost",
    guesses: result.guesses,
    mistakes: result.mistakes,
    timeMs: result.elapsedMs ?? 0,
  };
}

/** The stored server draft becomes an in-progress record for the board. */
export function dailyStateDraftToRecord(
  draft: NonNullable<DailyStateResponse["draft"]>,
): MadarikDailyRecord {
  return {
    status: "in_progress",
    guesses: draft.guesses,
    mistakes: draft.mistakes,
    timeMs: 0,
  };
}

function alreadyPlayed(
  puzzleDate: CivilDate,
  record: MadarikDailyRecord,
  input: DailyPageStateInput,
): DailyPageState {
  return {
    kind: "already-played",
    puzzleDate,
    record,
    payload: input.fetchStatus === "success" ? (input.payload ?? null) : null,
  };
}

function playable(
  puzzleDate: CivilDate,
  record: MadarikDailyRecord | null,
  input: DailyPageStateInput,
): DailyPageState {
  if (input.fetchStatus === "pending") {
    return { kind: "loading" };
  }

  if (input.fetchStatus === "error") {
    if (input.fetchErrorCode === "DAILY_PUZZLE_NOT_FOUND") {
      return { kind: "empty" };
    }
    return {
      kind: "error",
      message: getDailyFetchMessage(input.fetchErrorCode ?? "INTERNAL_ERROR"),
    };
  }

  if (input.payload === undefined) {
    return { kind: "error", message: getDailyFetchMessage("INTERNAL_ERROR") };
  }

  return {
    kind: "playable",
    puzzleDate,
    payload: input.payload,
    record,
  };
}

/**
 * Derives the one state the /daily screen may render. Precedence keeps every
 * surface honest: an unresolved session or Riyadh date never pretends to know
 * the day's outcome. For a signed-in user the database is the source of truth
 * (PRD §5.1) — a stored result or the session's own terminal record outranks
 * the puzzle request, the playable board waits for the server state so
 * "already played" can never be guessed, and the session attempt seeds the
 * board ahead of the server draft (this tab's live attempt, then the
 * reload-restore). A guest's attempt lives in memory only: their terminal
 * record outranks a failing request, and the puzzle request gates everything
 * else exactly as before.
 */
export function resolveDailyPageState(input: DailyPageStateInput): DailyPageState {
  if (input.puzzleDate === null || input.authPending) {
    return { kind: "loading" };
  }

  const puzzleDate = input.puzzleDate;

  if (input.signedIn) {
    if (input.serverState !== null && input.serverState.result !== null) {
      return alreadyPlayed(
        puzzleDate,
        dailyStateResultToRecord(input.serverState.result),
        input,
      );
    }

    if (input.memoryRecord !== null && input.memoryRecord.status !== "in_progress") {
      return alreadyPlayed(puzzleDate, input.memoryRecord, input);
    }

    if (input.serverStateStatus === "pending") {
      return { kind: "loading" };
    }

    if (input.serverStateStatus === "error") {
      return {
        kind: "error",
        message: getDailyStateFetchMessage(
          input.serverStateErrorCode ?? "INTERNAL_ERROR",
        ),
      };
    }

    const draft = input.serverState?.draft ?? null;
    const seedRecord =
      input.memoryRecord ?? (draft !== null ? dailyStateDraftToRecord(draft) : null);

    return playable(puzzleDate, seedRecord, input);
  }

  if (input.memoryRecord !== null && input.memoryRecord.status !== "in_progress") {
    return alreadyPlayed(puzzleDate, input.memoryRecord, input);
  }

  return playable(puzzleDate, input.memoryRecord, input);
}
