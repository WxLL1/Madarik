"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  selectDailyAttempt,
  useDailyAttemptStore,
} from "@/lib/daily/daily-attempt-store";
import {
  DailyFetchError,
  getDailyFetchMessage,
  isRetryableDailyFetchErrorCode,
} from "@/lib/daily/fetch-daily";
import { useDailyPuzzle } from "@/lib/daily/use-daily-puzzle";
import { useDailyState } from "@/lib/daily/use-daily-state";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { DAILY_STAGE_COUNT } from "@/lib/game/daily-constants";
import {
  dailyServerStateToRecord,
  resolveHomePuzzleCardState,
  shouldShowPuzzleCardError,
  type HomePuzzlePlayStatus,
} from "@/lib/home/puzzle-card-state";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

const STATUS_ACTIONS: Readonly<Record<HomePuzzlePlayStatus, string>> = {
  fresh: "العب لغز اليوم",
  in_progress: "متابعة اللعب",
  won: "عرض النتيجة",
  lost: "عرض النتيجة",
};

/**
 * Top home card linking into the 6-stage daily puzzle gauntlet (/daily).
 */
export function TodayPuzzleCard() {
  const puzzleDate = useRiyadhToday();
  const { user, isPending: authPending } = useMadarikSession();
  const signedIn = user !== null;
  const stateQuery = useDailyState(user?.id ?? null, puzzleDate);
  const memoryRecord = useDailyAttemptStore((state) =>
    selectDailyAttempt(state, puzzleDate),
  );
  const query = useDailyPuzzle(puzzleDate);

  const serverStateStatus = stateQuery.isPending
    ? "pending"
    : stateQuery.isError
      ? "error"
      : "success";
  const ready =
    !authPending &&
    puzzleDate !== null &&
    (!signedIn || serverStateStatus !== "pending");

  const dailyRecord =
    memoryRecord ?? (signedIn ? dailyServerStateToRecord(stateQuery.data) : undefined);

  const card = resolveHomePuzzleCardState({
    ready,
    puzzleDate,
    dailyRecord,
    fetchStatus: query.isPending ? "pending" : query.isError ? "error" : "success",
    fetchErrorCode:
      query.error instanceof DailyFetchError ? query.error.code : undefined,
    payload: query.data,
  });

  if (card.kind === "loading") {
    return (
      <div
        className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4 lg:h-full"
        aria-busy="true"
      >
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="mt-auto h-11 w-40" />
        <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-primary/25 bg-card px-4 py-4 lg:h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold leading-snug">
          لغز اليوم
          {card.puzzleNumber !== null && (
            <>
              {" "}
              <bdi className="tabular-nums">#{card.puzzleNumber}</bdi>
            </>
          )}
        </h2>
        <span className="text-xs font-medium text-muted-foreground">
          <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi> مراحل متوازنة
        </span>
      </div>

      {shouldShowPuzzleCardError(card) ? (
        <>
          <p className="leading-relaxed text-muted-foreground">
            {getDailyFetchMessage(card.fetchError)}
          </p>
          {isRetryableDailyFetchErrorCode(card.fetchError) && (
            <Button
              variant="outline"
              className="mt-auto h-11 min-w-32 self-start"
              onClick={() => void query.refetch()}
            >
              إعادة المحاولة
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="leading-relaxed text-muted-foreground">
            {card.playStatus === "fresh" ? (
              <>
                جولة يومية تجمع ألعاب المنصّة الست بتدرّج متوازن (
                <bdi className="tabular-nums">6</bdi> مراحل).
              </>
            ) : card.playStatus === "in_progress" ? (
              <>
                أنت في المرحلة{" "}
                <bdi className="tabular-nums">{card.currentStageNumber}</bdi> من{" "}
                <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi>.
              </>
            ) : (
              <>
                أنهيت لغز اليوم (اجتزت{" "}
                <bdi className="tabular-nums">{card.stagesPassed}</bdi> من{" "}
                <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi> مراحل).
              </>
            )}
          </p>
          <Button asChild size="lg" className="mt-auto h-11 min-w-32 self-start">
            <Link href="/daily">{STATUS_ACTIONS[card.playStatus]}</Link>
          </Button>
        </>
      )}
    </div>
  );
}
