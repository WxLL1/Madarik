"use client";

import { useState } from "react";
import {
  AwardIcon,
  CircleCheckIcon,
  CircleXIcon,
  LayersIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  Share2Icon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "cn";

import { DailyGroupBand } from "@/components/daily/daily-group-band";
import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  GamePostError,
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import { publicEnv } from "@/lib/env";
import { MAX_DAILY_MISTAKES, type DailyGameState } from "@/lib/game/daily-connections";
import type { Difficulty, Puzzle } from "@/lib/game/schemas";
import { buildWordConnectionsShareText, formatElapsedTime } from "@/lib/game/share";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
import {
  getWordConnectionsFetchMessage,
  WordConnectionsFetchError,
} from "@/lib/word-connections/fetch-word-connections-next";
import { useWordConnectionsFinish } from "@/lib/word-connections/use-word-connections-finish";
import { useWordConnectionsNext } from "@/lib/word-connections/use-word-connections-next";
import { WordConnectionsBoard } from "./word-connections-board";

interface CompletedRun {
  readonly puzzleId: string;
  readonly puzzle: Puzzle;
  readonly sessionToken: string | null;
  readonly outcome: "win" | "loss";
  readonly mistakes: number;
  readonly guesses: readonly (readonly Difficulty[])[];
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
}

function WordConnectionsSurface({
  children,
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-start gap-4 px-4 py-5 sm:justify-center sm:gap-6 sm:py-8",
        wide ? "max-w-md lg:max-w-5xl" : "max-w-md lg:max-w-xl",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

function isShareAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * Standalone always-available Word Connections screen (/word-connections):
 * serves puzzles from the approved bank without a daily attempt cap.
 */
export function WordConnectionsScreen() {
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();

  const [round, setRound] = useState(0);
  const [excludeId, setExcludeId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<CompletedRun | null>(null);

  const query = useWordConnectionsNext(round, excludeId, {
    enabled: completed === null,
  });
  const finish = useWordConnectionsFinish();

  const handleLoadNewPuzzle = (currentId: string | null) => {
    finish.reset();
    setCompleted(null);
    setExcludeId(currentId);
    setRound((value) => value + 1);
  };

  const handleComplete = (
    puzzleId: string,
    puzzle: Puzzle,
    sessionToken: string | null,
  ) => {
    return (attempt: DailyGameState, elapsedMs: number) => {
      const outcome = attempt.status === "won" ? "win" : "loss";
      setCompleted({
        puzzleId,
        puzzle,
        sessionToken,
        outcome,
        mistakes: attempt.mistakes,
        guesses: attempt.guesses,
        elapsedMs,
        summary: null,
      });

      if (!signedIn || sessionToken === null) {
        return;
      }

      finish.mutate(
        {
          puzzle_id: puzzleId,
          outcome,
          mistakes: attempt.mistakes,
          elapsed_ms: elapsedMs,
          guesses: attempt.guesses.map((row) => [...row]),
          session_token: sessionToken,
        },
        {
          onSuccess: (summary) => {
            setCompleted((current) =>
              current && current.puzzleId === puzzleId
                ? { ...current, summary }
                : current,
            );
          },
        },
      );
    };
  };

  const handleShare = async (run: CompletedRun) => {
    const text = buildWordConnectionsShareText({
      guesses: run.guesses,
      mistakes: run.mistakes,
      timeMs: run.elapsedMs,
      siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
    });

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (isShareAbort(error)) {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      toast.success("نُسِخت نتيجتك.");
    } catch {
      toast.error("تعذّر نسخ النتيجة. حاول مرة أخرى.");
    }
  };

  if (completed !== null) {
    const won = completed.outcome === "win";
    const summary = completed.summary;
    const finishFailureCode: GamePostErrorCode | null =
      finish.isError && finish.error instanceof GamePostError
        ? finish.error.code
        : null;

    return (
      <WordConnectionsSurface wide aria-label="نتيجة الربط اللغوي">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
          <Badge
            variant={won ? "secondary" : "destructive"}
            className="h-7 px-3 text-sm"
          >
            {won ? (
              <CircleCheckIcon aria-hidden="true" />
            ) : (
              <CircleXIcon aria-hidden="true" />
            )}
            {won ? "أحسنت! حللت اللغز" : "انتهت المحاولات"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
          <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              الوقت:{" "}
              <bdi className="tabular-nums font-semibold text-foreground">
                {formatElapsedTime(completed.elapsedMs)}
              </bdi>
              ، والأخطاء: <bdi className="tabular-nums">{completed.mistakes}</bdi> من{" "}
              <bdi className="tabular-nums">{MAX_DAILY_MISTAKES}</bdi>.
            </p>

            {signedIn ? (
              <div className="flex flex-col gap-3">
                {finish.isPending && <Skeleton className="h-12 w-full" />}
                {summary !== null && (
                  <>
                    {summary.xp_awarded > 0 ? (
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        نقاط الخبرة المكتسبة:{" "}
                        <bdi className="tabular-nums font-semibold text-foreground">
                          +{summary.xp_awarded}
                        </bdi>{" "}
                        نقطة.
                      </p>
                    ) : summary.base_xp > 0 ? (
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
                        <bdi className="tabular-nums">1,000</bdi> نقطة).
                      </p>
                    ) : null}

                    <StreakSummary
                      current={summary.streak.current}
                      best={summary.streak.best}
                    />

                    {summary.challenge_credited && (
                      <Badge variant="secondary" className="h-7 px-3 text-sm">
                        <SparklesIcon aria-hidden="true" />
                        أكملتَ التحدّي اليومي (+<bdi className="tabular-nums">
                          50
                        </bdi>{" "}
                        نقطة)
                      </Badge>
                    )}

                    {summary.new_milestones.map((days) => (
                      <Badge
                        key={days}
                        variant="secondary"
                        className="h-7 px-3 text-sm"
                      >
                        <SparklesIcon aria-hidden="true" />
                        إنجاز سلسلة <bdi className="tabular-nums">{days}</bdi> أيام
                      </Badge>
                    ))}

                    {summary.new_achievements.map((key) => (
                      <Badge key={key} variant="secondary" className="h-7 px-3 text-sm">
                        <AwardIcon aria-hidden="true" />
                        إنجاز مفتوح:{" "}
                        {resolveAchievementTitle(key, me.data?.achievements)}
                      </Badge>
                    ))}
                  </>
                )}

                {finishFailureCode !== null && (
                  <div className="flex flex-col gap-2">
                    <Alert variant="destructive">
                      <TriangleAlertIcon aria-hidden="true" />
                      <AlertTitle>{getGamePostMessage(finishFailureCode)}</AlertTitle>
                    </Alert>
                    {isRetryableGamePostErrorCode(finishFailureCode) &&
                      completed.sessionToken !== null && (
                        <Button
                          type="button"
                          size="lg"
                          className="h-11 self-start"
                          onClick={() => {
                            finish.mutate(
                              {
                                puzzle_id: completed.puzzleId,
                                outcome: completed.outcome,
                                mistakes: completed.mistakes,
                                elapsed_ms: completed.elapsedMs,
                                guesses: completed.guesses.map((row) => [...row]),
                                session_token: completed.sessionToken!,
                              },
                              {
                                onSuccess: (nextSummary) => {
                                  setCompleted((current) =>
                                    current
                                      ? { ...current, summary: nextSummary }
                                      : current,
                                  );
                                },
                              },
                            );
                          }}
                        >
                          <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                          أعد الحفظ
                        </Button>
                      )}
                  </div>
                )}
              </div>
            ) : (
              <GuestSavePrompt />
            )}

            <div className="flex flex-wrap justify-start gap-2 pt-1">
              <Button
                type="button"
                size="lg"
                className="h-11 min-w-32"
                onClick={() => handleLoadNewPuzzle(completed.puzzleId)}
              >
                <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
                لغز جديد
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-11 min-w-32"
                onClick={() => void handleShare(completed)}
              >
                <Share2Icon data-icon="inline-start" aria-hidden="true" />
                شارك النتيجة
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
                <Link href="/">الصفحة الرئيسية</Link>
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2" aria-label="الحل الكامل">
            {completed.puzzle.groups.map((group) => (
              <DailyGroupBand key={group.difficulty} group={group} />
            ))}
          </div>
        </div>
      </WordConnectionsSurface>
    );
  }

  if (query.isPending) {
    return (
      <WordConnectionsSurface wide aria-busy="true" aria-label="الربط اللغوي">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
          <Skeleton className="h-6 w-24 rounded-4xl" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="flex flex-col gap-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
            </p>
            <Skeleton className="h-10 w-full rounded-lg" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 16 }, (_, index) => (
              <Skeleton key={index} className="h-19 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </WordConnectionsSurface>
    );
  }

  if (query.isError) {
    const fetchError =
      query.error instanceof WordConnectionsFetchError
        ? query.error
        : new WordConnectionsFetchError("INTERNAL_ERROR", "");

    if (fetchError.code === "PUZZLE_UNAVAILABLE") {
      return (
        <WordConnectionsSurface aria-label="الربط اللغوي">
          <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
          <Empty className="flex-1 border">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="size-12">
                <LayersIcon aria-hidden="true" className="size-6" />
              </EmptyMedia>
              <EmptyTitle className="text-base font-semibold">
                لا توجد ألغاز متاحة حاليًا
              </EmptyTitle>
              <EmptyDescription>
                حاول تحديث الصفحة أو العودة لاحقًا للتمرين.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  size="lg"
                  className="h-11 min-w-32"
                  onClick={() => void query.refetch()}
                  disabled={query.isFetching}
                >
                  {query.isFetching ? (
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                  ) : (
                    <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                  )}
                  أعد المحاولة
                </Button>
                <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
                  <Link href="/">الصفحة الرئيسية</Link>
                </Button>
              </div>
            </EmptyContent>
          </Empty>
        </WordConnectionsSurface>
      );
    }

    return (
      <WordConnectionsSurface aria-label="الربط اللغوي">
        <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{getWordConnectionsFetchMessage(fetchError.code)}</AlertTitle>
        </Alert>
        <Button
          size="lg"
          className="h-11 min-w-32 self-start"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          أعد المحاولة
        </Button>
      </WordConnectionsSurface>
    );
  }

  const data = query.data;

  return (
    <WordConnectionsSurface wide aria-label="الربط اللغوي">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
          {signedIn && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              حللت <bdi className="tabular-nums">{data.solvedCount}</bdi> من{" "}
              <bdi className="tabular-nums">{data.totalCount}</bdi> لغزًا
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 shrink-0 px-3"
          disabled={query.isFetching}
          onClick={() => handleLoadNewPuzzle(data.puzzle.id)}
        >
          <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
          لغز جديد
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
          </p>

          {data.repeat && (
            <p
              role="status"
              className="rounded-lg border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground"
            >
              أكملتَ جميع الألغاز المتاحة؛ يُعرض لك لغز إضافي للتمرين.
            </p>
          )}
        </div>

        <WordConnectionsBoard
          key={`${data.puzzle.id}-${round}`}
          puzzle={data.puzzle.payload}
          onComplete={handleComplete(
            data.puzzle.id,
            data.puzzle.payload,
            data.session_token ?? null,
          )}
        />
      </div>
    </WordConnectionsSurface>
  );
}
