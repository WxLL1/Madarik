import type { DailyStateResponse } from "@/lib/api/daily-state";
import type { DailyFetchErrorCode } from "@/lib/daily/fetch-daily";
import {
  dailyStateDraftToRecord,
  dailyStateResultToRecord,
} from "@/lib/daily/page-state";
import type { DailyRecord } from "@/lib/daily/daily-record";
import type { DailyBundlePayload } from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";

export type DailyFetchStatus = "pending" | "error" | "success";

export interface HomePuzzleCardInput {
  readonly ready: boolean;
  readonly puzzleDate: CivilDate | null;
  readonly dailyRecord: DailyRecord | undefined;
  readonly fetchStatus: DailyFetchStatus;
  readonly fetchErrorCode?: DailyFetchErrorCode;
  readonly payload?: DailyBundlePayload;
}

export type HomePuzzlePlayStatus = "fresh" | "in_progress" | "won" | "lost";

export type HomePuzzleCardState =
  | { readonly kind: "loading" }
  | {
      readonly kind: "ready";
      readonly puzzleNumber: number | null;
      readonly playStatus: HomePuzzlePlayStatus;
      readonly currentStageNumber: number;
      readonly stagesPassed: number;
      readonly fetchError: DailyFetchErrorCode | null;
    };

export function dailyServerStateToRecord(
  state: DailyStateResponse | undefined,
): DailyRecord | undefined {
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

  const currentStageNumber =
    record === undefined ? 1 : Math.min(6, record.currentStageIndex + 1);
  const stagesPassed =
    record === undefined
      ? 0
      : record.completedStages.filter((stage) => stage.passed).length;

  return {
    kind: "ready",
    puzzleNumber,
    playStatus,
    currentStageNumber,
    stagesPassed,
    fetchError,
  };
}

export function shouldShowPuzzleCardError(
  state: Extract<HomePuzzleCardState, { kind: "ready" }>,
): state is Extract<HomePuzzleCardState, { kind: "ready" }> & {
  readonly fetchError: DailyFetchErrorCode;
} {
  return state.playStatus === "fresh" && state.fetchError !== null;
}
