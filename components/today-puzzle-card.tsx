"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DailyFetchError,
  getDailyFetchMessage,
  isRetryableDailyFetchErrorCode,
} from "@/lib/daily/fetch-daily";
import {
  selectDailyAttempt,
  useDailyAttemptStore,
} from "@/lib/daily/daily-attempt-store";
import { dailyServerStateToRecord } from "@/lib/home/puzzle-card-state";
import { useDailyPuzzle } from "@/lib/daily/use-daily-puzzle";
import { useDailyState } from "@/lib/daily/use-daily-state";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import {
  resolveHomePuzzleCardState,
  shouldShowPuzzleCardError,
  type HomePuzzlePlayStatus,
} from "@/lib/home/puzzle-card-state";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

/** One line and one action per attempt state; the session layer decides, not the network. */
const STATUS_COPY: Record<HomePuzzlePlayStatus, { line: string; action: string }> = {
  fresh: { line: "لغز اليوم جاهز.", action: "العب لغز اليوم" },
  in_progress: { line: "لديك محاولة لم تكتمل بعد.", action: "متابعة اللعب" },
  won: { line: "أنهيت لغز اليوم.", action: "عرض النتيجة" },
  lost: { line: "انتهت محاولتك لليوم.", action: "عرض النتيجة" },
};

/**
 * The home page's entry to the daily game: the puzzle number comes from the
 * same cached query the /daily screen uses, while the status line and the
 * action come from the session layer — the database's stored day for a
 * signed-in user (PRD §5.1), the memory attempt for a guest. A fetch failure
 * only stands between the player and the game while the day is still fresh; a
 * started or finished attempt keeps its own action with the number omitted.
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
    /* Mirrors the ready layout so the swap causes no structural jump. */
    return (
      <div
        className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4"
        aria-busy="true"
      >
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-11 w-40" />
        <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
      </div>
    );
  }

  const copy = STATUS_COPY[card.playStatus];

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4">
      <h2 className="text-2xl font-semibold leading-snug">
        لغز اليوم
        {card.puzzleNumber !== null && (
          <>
            {" "}
            <bdi className="tabular-nums">#{card.puzzleNumber}</bdi>
          </>
        )}
      </h2>
      {shouldShowPuzzleCardError(card) ? (
        <>
          <p className="leading-relaxed text-muted-foreground">
            {getDailyFetchMessage(card.fetchError)}
          </p>
          {isRetryableDailyFetchErrorCode(card.fetchError) && (
            <Button
              variant="outline"
              className="h-11 min-w-32 self-start"
              onClick={() => void query.refetch()}
            >
              إعادة المحاولة
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="leading-relaxed text-muted-foreground">{copy.line}</p>
          <Button asChild size="lg" className="h-11 min-w-32 self-start">
            <Link href="/daily">{copy.action}</Link>
          </Button>
        </>
      )}
    </div>
  );
}
