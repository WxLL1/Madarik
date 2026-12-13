import type { DailyStateResponse } from "@/lib/api/daily-state";
import {
  getDailyFetchMessage,
  isRetryableDailyFetchErrorCode,
  type DailyFetchErrorCode,
} from "@/lib/daily/fetch-daily";
import {
  getDailyStateFetchMessage,
  isRetryableDailyStateFetchErrorCode,
  type DailyStateFetchErrorCode,
} from "@/lib/daily/fetch-daily-state";
import { DAILY_STAGE_COUNT } from "@/lib/game/daily-constants";
import type { DailyBundlePayload } from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { DailyRecord } from "./daily-record";

export type DailyFetchStatus = "pending" | "error" | "success";
export type DailyServerStateStatus = "pending" | "error" | "success";

export interface DailyPageInput {
  readonly puzzleDate: CivilDate | null;
  readonly authPending: boolean;
  readonly signedIn: boolean;
  readonly serverStateStatus: DailyServerStateStatus;
  readonly serverStateErrorCode?: DailyStateFetchErrorCode | null;
  readonly serverState?: DailyStateResponse | null;
  readonly memoryRecord: DailyRecord | undefined;
  readonly fetchStatus: DailyFetchStatus;
  readonly fetchErrorCode?: DailyFetchErrorCode;
  readonly payload?: DailyBundlePayload;
}

export type DailyPageState =
  | { readonly kind: "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "error"; readonly message: string }
  | {
      readonly kind: "already-played";
      readonly puzzleDate: CivilDate;
      readonly record: DailyRecord;
      readonly payload: DailyBundlePayload | null;
    }
  | {
      readonly kind: "ready";
      readonly puzzleDate: CivilDate;
      readonly payload: DailyBundlePayload;
      readonly record: DailyRecord | null;
    };

export function dailyStateResultToRecord(
  result: NonNullable<DailyStateResponse["result"]>,
): DailyRecord {
  const fallbackTimeMs = result.stages.reduce((sum, stage) => sum + stage.timeMs, 0);
  return {
    status: result.outcome === "win" ? "won" : "lost",
    currentStageIndex: DAILY_STAGE_COUNT - 1,
    completedStages: result.stages,
    totalMistakes: result.totalMistakes,
    timeMs: result.elapsedMs ?? fallbackTimeMs,
  };
}

export function dailyStateDraftToRecord(
  draft: NonNullable<DailyStateResponse["draft"]>,
): DailyRecord {
  return {
    status: "in_progress",
    currentStageIndex: draft.currentStageIndex,
    completedStages: draft.completedStages,
    totalMistakes: draft.completedStages.reduce(
      (sum, stage) => sum + stage.mistakes,
      0,
    ),
    timeMs: draft.completedStages.reduce((sum, stage) => sum + stage.timeMs, 0),
  };
}

function resolveDailyRecord(input: DailyPageInput): DailyRecord | undefined {
  if (!input.signedIn) {
    return input.memoryRecord;
  }

  const serverResult = input.serverState?.result ?? null;
  if (serverResult !== null) {
    return dailyStateResultToRecord(serverResult);
  }

  if (input.memoryRecord !== undefined) {
    return input.memoryRecord;
  }

  const serverDraft = input.serverState?.draft ?? null;
  return serverDraft !== null ? dailyStateDraftToRecord(serverDraft) : undefined;
}

/**
 * Pure state machine deciding the /daily screen view from session, DB state,
 * memory progress, and daily bundle payload.
 */
export function resolveDailyPageState(input: DailyPageInput): DailyPageState {
  if (input.puzzleDate === null || input.authPending) {
    return { kind: "loading" };
  }

  if (input.signedIn) {
    if (input.serverStateStatus === "pending") {
      return { kind: "loading" };
    }
    if (input.serverStateStatus === "error") {
      const code = input.serverStateErrorCode ?? "INTERNAL_ERROR";
      if (code === "UNAUTHORIZED") {
        if (input.memoryRecord === undefined) {
          return { kind: "error", message: getDailyStateFetchMessage(code) };
        }
      } else if (isRetryableDailyStateFetchErrorCode(code)) {
        return { kind: "error", message: getDailyStateFetchMessage(code) };
      }
    }
  }

  const record = resolveDailyRecord(input);

  if (record !== undefined && record.status !== "in_progress") {
    return {
      kind: "already-played",
      puzzleDate: input.puzzleDate,
      record,
      payload: input.fetchStatus === "success" ? (input.payload ?? null) : null,
    };
  }

  if (input.fetchStatus === "pending") {
    return { kind: "loading" };
  }

  if (input.fetchStatus === "error") {
    const code = input.fetchErrorCode ?? "INTERNAL_ERROR";
    if (!isRetryableDailyFetchErrorCode(code)) {
      return { kind: "empty" };
    }
    return { kind: "error", message: getDailyFetchMessage(code) };
  }

  if (input.payload === undefined) {
    return { kind: "error", message: getDailyFetchMessage("INTERNAL_ERROR") };
  }

  return {
    kind: "ready",
    puzzleDate: input.puzzleDate,
    payload: input.payload,
    record: record ?? null,
  };
}
