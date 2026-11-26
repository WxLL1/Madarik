import type { CivilDate } from "@/lib/game/riyadh-date";
import type { DailyPayload } from "@/lib/game/schemas";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import type { DailyFetchErrorCode } from "./fetch-daily";

export type DailyFetchStatus = "pending" | "error" | "success";

export interface DailyPageStateInput {
  /** Local storage is not trusted until the persisted store has hydrated. */
  readonly hydrationReady: boolean;
  /** The Riyadh date is a client-only snapshot; nothing renders before it. */
  readonly puzzleDate: CivilDate | null;
  readonly dailyRecord: MadarikDailyRecord | undefined;
  readonly fetchStatus: DailyFetchStatus;
  readonly fetchErrorCode?: DailyFetchErrorCode;
  readonly payload?: DailyPayload;
}

export type DailyPageState =
  | { readonly kind: "loading" }
  | {
      readonly kind: "error";
      readonly code: Exclude<DailyFetchErrorCode, "DAILY_PUZZLE_NOT_FOUND">;
    }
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

/**
 * Derives the one state the /daily screen may render. Precedence keeps every
 * surface honest: an unhydrated store or an unresolved Riyadh date never
 * pretends to know the day's outcome, a finished local attempt outranks a
 * failing request — the player's result is already a fact — and the playable
 * state carries the resolved date the board must start its attempt with.
 */
export function resolveDailyPageState(input: DailyPageStateInput): DailyPageState {
  if (!input.hydrationReady || input.puzzleDate === null) {
    return { kind: "loading" };
  }

  const puzzleDate = input.puzzleDate;

  const record = input.dailyRecord;
  if (record !== undefined && record.status !== "in_progress") {
    return {
      kind: "already-played",
      puzzleDate,
      record,
      payload: input.fetchStatus === "success" ? (input.payload ?? null) : null,
    };
  }

  if (input.fetchStatus === "pending") {
    return { kind: "loading" };
  }

  if (input.fetchStatus === "error") {
    if (input.fetchErrorCode === "DAILY_PUZZLE_NOT_FOUND") {
      return { kind: "empty" };
    }
    return { kind: "error", code: input.fetchErrorCode ?? "INTERNAL_ERROR" };
  }

  if (input.payload === undefined) {
    return { kind: "error", code: "INTERNAL_ERROR" };
  }

  return {
    kind: "playable",
    puzzleDate,
    payload: input.payload,
    record: record ?? null,
  };
}
