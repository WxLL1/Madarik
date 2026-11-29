import type { DailyStateResponse } from "@/lib/api/daily-state";
import type { DailyFetchErrorCode } from "@/lib/daily/fetch-daily";
import {
  dailyStateDraftToRecord,
  dailyStateResultToRecord,
} from "@/lib/daily/page-state";
import type { DailyPayload } from "@/lib/game/schemas";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { MadarikDailyRecord } from "@/lib/store/schema";

export type DailyFetchStatus = "pending" | "error" | "success";

export interface HomePuzzleCardInput {
  /** Nothing renders before the session and — for a signed-in user — the
   *  server's daily state are known; an unready card never pretends to know
   *  the day's outcome. */
  readonly ready: boolean;
  /** The Riyadh date is a client-only snapshot; nothing renders before it. */
  readonly puzzleDate: CivilDate | null;
  readonly dailyRecord: MadarikDailyRecord | undefined;
  readonly fetchStatus: DailyFetchStatus;
  readonly fetchErrorCode?: DailyFetchErrorCode;
  readonly payload?: DailyPayload;
}

/** How far today's attempt has gotten, from the local record alone. */
export type HomePuzzlePlayStatus = "fresh" | "in_progress" | "won" | "lost";

export type HomePuzzleCardState =
  | { readonly kind: "loading" }
  | {
      readonly kind: "ready";
      /** Known only after the day's payload resolves; the card degrades without it. */
      readonly puzzleNumber: number | null;
      readonly playStatus: HomePuzzlePlayStatus;
      readonly fetchError: DailyFetchErrorCode | null;
    };

/** The server's stored day becomes the card's record, or undefined when the
 *  day is fresh there. The session attempt outranks it (see the card). */
export function dailyServerStateToRecord(
  state: DailyStateResponse | undefined,
): MadarikDailyRecord | undefined {
  if (state === undefined) {
    return undefined;
  }
  if (state.result !== null) {
    return dailyStateResultToRecord(state.result);
  }
  if (state.draft !== null) {
    return dailyStateDraftToRecord(state.draft);
  }
  return undefined;
}

/**
 * Derives the one state the home puzzle card may render. The record decides
 * the status and the call to action as soon as the session layer is ready;
 * the network only contributes the puzzle number. A fetch error matters by
 * itself only when there is no attempt yet — a finished day stays a finished
 * day regardless of the request, and the number is simply omitted. A failed
 * server-state read reads as a fresh day: the /daily screen resolves the
 * truth from the database when the player follows the card's action.
 */
export function resolveHomePuzzleCardState(
  input: HomePuzzleCardInput,
): HomePuzzleCardState {
  if (!input.ready || input.puzzleDate === null) {
    return { kind: "loading" };
  }

  const record = input.dailyRecord;
  const playStatus: HomePuzzlePlayStatus =
    record === undefined ? "fresh" : record.status;

  const fetchError =
    input.fetchStatus === "error" ? (input.fetchErrorCode ?? "INTERNAL_ERROR") : null;

  const puzzleNumber =
    input.fetchStatus === "success" ? (input.payload?.number ?? null) : null;

  return { kind: "ready", puzzleNumber, playStatus, fetchError };
}

/**
 * Whether the fetch error stands between the player and the game: it is shown
 * with a retry only for a fresh day. A started or finished attempt outranks
 * the request, so the card keeps its own action instead.
 */
export function shouldShowPuzzleCardError(
  state: Extract<HomePuzzleCardState, { kind: "ready" }>,
): state is Extract<HomePuzzleCardState, { kind: "ready" }> & {
  readonly fetchError: DailyFetchErrorCode;
} {
  return state.playStatus === "fresh" && state.fetchError !== null;
}
