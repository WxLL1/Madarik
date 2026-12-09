"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  HeartIcon,
  RefreshCwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  XCircleIcon,
} from "lucide-react";
import { cn } from "cn";

import { ArabicCount } from "@/components/arabic-count";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { HowToPlayDialog } from "@/components/how-to-play-dialog";
import { ShareResultButton } from "@/components/share-result-button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { trackGameFinished, trackGameStarted } from "@/lib/analytics/track-analytics-event";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  GamePostError,
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  postGameJson,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import { gameResultSummarySchema, type GameResultSummary } from "@/lib/api/game-result";
import { rootsNextResponseSchema, type RootsNextResponse } from "@/lib/api/roots";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import {
  createRootsSession,
  formatRootDisplay,
  pickRootWord,
  ROOTS_DERIVATIONS_PER_STAGE,
  ROOTS_MAX_LIVES,
  ROOTS_STAGES_PER_SESSION,
  type RootsSessionState,
} from "@/lib/game/roots";
import type { RootPuzzleEntry } from "@/lib/game/roots-bank";
import { buildRootsShareText } from "@/lib/game/share";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import {
  LEADERBOARDS_QUERY_KEY,
  ME_QUERY_KEY,
  ROOTS_NEXT_QUERY_KEY,
} from "@/lib/query-keys";

async function fetchRootsBundle(excludeIds: readonly number[]): Promise<RootsNextResponse> {
  const query =
    excludeIds.length > 0 ? `?exclude=${encodeURIComponent(excludeIds.join(","))}` : "";
  let response: Response;
  try {
    response = await fetch(`/api/games/roots/next${query}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new GamePostError("NETWORK_ERROR", getGamePostMessage("NETWORK_ERROR"));
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GamePostError("INTERNAL_ERROR", getGamePostMessage("INTERNAL_ERROR"));
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: GamePostErrorCode = parsedError.success
      ? parsedError.data.error.code
      : "INTERNAL_ERROR";
    throw new GamePostError(code, getGamePostMessage(code));
  }

  const parsed = rootsNextResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new GamePostError("INTERNAL_ERROR", getGamePostMessage("INTERNAL_ERROR"));
  }
  return parsed.data;
}

const STAGE_DIFFICULTY_LABELS: Readonly<Record<1 | 2 | 3, string>> = {
  1: "جذر واضح",
  2: "أوزان متداخلة",
  3: "إعلال ومضاعف",
};

/**
 * `/roots` screen ("شبكة الجذور" — E9.6): 3 progressive MSA trilateral root
 * stages with a 3×3 tactile word grid, 5 derivatives + 4 lookalike distractors,
 * 3 lives, instant morphological pattern feedback, and server-verified submission.
 */
export function RootsScreen() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const [runKey, setRunKey] = useState(1);
  const [excludeIds, setExcludeIds] = useState<readonly number[]>([]);

  const bundleQuery = useQuery({
    queryKey: [ROOTS_NEXT_QUERY_KEY, runKey, signedIn],
    queryFn: () => fetchRootsBundle(excludeIds),
    enabled: !sessionPending,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => {
      if (error instanceof GamePostError && !isRetryableGamePostErrorCode(error.code)) {
        return false;
      }
      return failureCount < 1;
    },
  });

  const handleNewGame = useCallback(
    (playedIds: readonly number[]) => {
      const merged = [...playedIds, ...excludeIds].slice(0, 12);
      setExcludeIds(merged);
      setRunKey((prev) => prev + 1);
    },
    [excludeIds],
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-bold leading-snug text-foreground sm:text-3xl">
            شبكة الجذور
          </h1>
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            ميّز المشتقّات الخمسة الأصيلة لكلّ جذر ثلاثي من بين الكلمات الدخيلة عبر{" "}
            <bdi className="tabular-nums">3</bdi> مراحل متدرّجة.
          </p>
        </div>
        <HowToPlayDialog game="roots" />
      </header>

      {sessionPending || bundleQuery.isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-28 w-full rounded-xl" />
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 9 }, (_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-xl" />
            ))}
          </div>
          <p className="sr-only">جارٍ تحميل جولة شبكة الجذور…</p>
        </div>
      ) : bundleQuery.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle className="leading-relaxed">
            {bundleQuery.error instanceof GamePostError
              ? getGamePostMessage(bundleQuery.error.code)
              : getGamePostMessage("INTERNAL_ERROR")}
          </AlertTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 h-11"
            onClick={() => void bundleQuery.refetch()}
          >
            <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
            إعادة المحاولة
          </Button>
        </Alert>
      ) : (
        <RootsGameInstance
          key={`${runKey}-${bundleQuery.data.session_token ?? "guest"}`}
          bundle={bundleQuery.data}
          signedIn={signedIn}
          onNewGame={handleNewGame}
        />
      )}
    </div>
  );
}

interface RootsGameInstanceProps {
  readonly bundle: RootsNextResponse;
  readonly signedIn: boolean;
  readonly onNewGame: (playedIds: readonly number[]) => void;
}

function toRootEntries(bundle: RootsNextResponse): RootPuzzleEntry[] {
  return bundle.stages.map((stage) => ({
    id: stage.id,
    difficulty: stage.difficulty,
    root: stage.root,
    meaning: stage.meaning,
    derivatives: stage.derivatives as unknown as RootPuzzleEntry["derivatives"],
    distractors: stage.distractors as unknown as RootPuzzleEntry["distractors"],
  }));
}

function RootsGameInstance({ bundle, signedIn, onNewGame }: RootsGameInstanceProps) {
  const queryClient = useQueryClient();
  const riyadhToday = useRiyadhToday();

  const entries = useMemo(() => toRootEntries(bundle), [bundle]);
  const [sessionState, setSessionState] = useState<RootsSessionState>(() =>
    createRootsSession(
      entries,
      Math.random,
      bundle.stages.map((stage) => stage.words),
    ),
  );
  const [lastFeedbackText, setLastFeedbackText] = useState<string | null>(null);
  const [summary, setSummary] = useState<GameResultSummary | null>(null);
  const [finishPending, setFinishPending] = useState(false);
  const [finishFailure, setFinishFailure] = useState<{
    readonly code: GamePostErrorCode;
  } | null>(null);
  const [elapsedMsSnapshot, setElapsedMsSnapshot] = useState<number>(0);

  const startedAtRef = useRef<number | null>(null);
  const startTrackedRef = useRef(false);
  const finishHandledRef = useRef(false);

  const finished = sessionState.status !== "in_progress";
  const resultHeadingRef = useFocusOnTransition(finished, sessionState.status);
  useCelebrationConfetti(sessionState.status === "won");

  useEffect(() => {
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now();
    }
    if (!startTrackedRef.current) {
      startTrackedRef.current = true;
      trackGameStarted({ game: "roots", signedIn });
    }
  }, [signedIn]);

  const submitFinish = useCallback(
    async (finalState: RootsSessionState, elapsedMs: number) => {
      if (!signedIn || bundle.session_token === null) {
        return;
      }
      setFinishPending(true);
      setFinishFailure(null);

      const submittedStages: Array<{ puzzleId: number; picks: string[] }> = [];
      for (let i = 0; i < finalState.stages.length; i += 1) {
        const picks = finalState.allPicksByStage[i] ?? [];
        if (picks.length === 0) {
          break;
        }
        submittedStages.push({
          puzzleId: finalState.stages[i]!.id,
          picks: [...picks],
        });
      }

      try {
        const result = await postGameJson(
          "/api/games/roots/submit",
          {
            session_token: bundle.session_token,
            stages: submittedStages,
            elapsed_ms: elapsedMs,
          },
          gameResultSummarySchema,
        );
        setSummary(result);
        void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
        void queryClient.invalidateQueries({ queryKey: [LEADERBOARDS_QUERY_KEY] });
      } catch (error) {
        const code: GamePostErrorCode =
          error instanceof GamePostError ? error.code : "INTERNAL_ERROR";
        setFinishFailure({ code });
      } finally {
        setFinishPending(false);
      }
    },
    [bundle.session_token, queryClient, signedIn],
  );

  const handleWordTap = useCallback(
    (word: string) => {
      if (sessionState.status !== "in_progress") {
        return;
      }

      const nowMs = Date.now();
      if (startedAtRef.current === null) {
        startedAtRef.current = nowMs;
      }

      const prevStageIndex = sessionState.stageIndex;
      const prevStageEntry = sessionState.stages[prevStageIndex]!;
      const nextState = pickRootWord(sessionState, word);
      if (nextState === sessionState) {
        return;
      }

      setSessionState(nextState);

      const feedbackInCurrent =
        nextState.stageIndex === prevStageIndex
          ? nextState.feedbackByWordInStage[word]
          : null;
      if (feedbackInCurrent !== null && feedbackInCurrent !== undefined) {
        setLastFeedbackText(`${word}: ${feedbackInCurrent.detail}`);
      } else if (nextState.stageIndex > prevStageIndex) {
        setLastFeedbackText(
          `أحسنت! أتممت جذر «${formatRootDisplay(prevStageEntry.root)}» — انتقل إلى المرحلة التالية.`,
        );
      }

      if (nextState.status === "in_progress") {
        if (nextState.mistakes > sessionState.mistakes) {
          playPuzzleCue("mistake");
        } else if (nextState.stageIndex > prevStageIndex) {
          playPuzzleCue("solve");
        } else {
          playPuzzleCue("groupReveal", {
            difficulty: prevStageEntry.difficulty,
          });
        }
        return;
      }

      if (!finishHandledRef.current) {
        finishHandledRef.current = true;
        const elapsedMs = Math.max(0, nowMs - startedAtRef.current);
        setElapsedMsSnapshot(elapsedMs);
        playPuzzleCue(nextState.status === "won" ? "win" : "lifeLoss");
        markPwaGameCompleted();
        trackGameFinished({
          game: "roots",
          signedIn,
          result: nextState.status === "won" ? "won" : "lost",
          mistakes: nextState.mistakes,
          timeMs: elapsedMs,
        });
        void submitFinish(nextState, elapsedMs);
      }
    },
    [sessionState, signedIn, submitFinish],
  );

  const activeStage = sessionState.stages[sessionState.stageIndex]!;
  const activeWords = sessionState.shuffledWordsByStage[sessionState.stageIndex] ?? [];
  const stagesPassed = sessionState.completedStages.filter((stage) => stage.passed).length;

  const guestReward = useMemo(() => {
    if (signedIn || !finished) {
      return null;
    }
    return computeGuestPotentialReward(
      {
        game: "roots",
        outcome: sessionState.status === "won" ? "win" : "loss",
        stagesPassed,
        mistakes: sessionState.mistakes,
      },
      riyadhToday,
    );
  }, [finished, riyadhToday, sessionState.mistakes, sessionState.status, signedIn, stagesPassed]);

  if (finished) {
    const won = sessionState.status === "won";

    return (
      <section aria-live="polite" className="flex flex-col gap-5">
        <div
          className={cn(
            "flex flex-col gap-3 rounded-xl border p-5 sm:p-6",
            won
              ? "border-primary/35 bg-primary/8"
              : "border-border bg-card",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              ref={resultHeadingRef}
              tabIndex={-1}
              className="text-xl font-bold leading-snug text-foreground outline-none sm:text-2xl"
            >
              {won ? "أتممتَ الجذور الثلاثة بنجاح!" : "انتهت الأرواح المتاحة"}
            </h2>
            <Badge variant={won ? "default" : "secondary"} className="text-xs">
              <bdi dir="ltr" className="tabular-nums">
                {stagesPassed} / {ROOTS_STAGES_PER_SESSION}
              </bdi>{" "}
              مراحل
            </Badge>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            استخرجتَ{" "}
            <bdi dir="ltr" className="font-semibold text-foreground tabular-nums">
              {sessionState.correctDerivations} / 15
            </bdi>{" "}
            مشتقًا صحيحًا مع <ArabicCount count={sessionState.mistakes} unit="mistake" />.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <ShareResultButton
              game="roots"
              buildText={() =>
                buildRootsShareText({
                  stagesPassed,
                  correctDerivations: sessionState.correctDerivations,
                  mistakes: sessionState.mistakes,
                  siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
                })
              }
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 min-w-32"
              onClick={() => onNewGame(entries.map((item) => item.id))}
            >
              <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
              جولة جديدة
            </Button>
          </div>
        </div>

        <GameProgressionSummary
          signedIn={signedIn}
          summary={summary}
          finishPending={finishPending}
          finishFailure={finishFailure}
          onRetryFinish={() => void submitFinish(sessionState, elapsedMsSnapshot)}
          signInHref="/signin?next=/roots"
          guestConversion={
            guestReward !== null
              ? {
                  potentialXp: guestReward.totalPotentialXp,
                  challengeBonusXp: guestReward.dailyChallengeBonusXp,
                  game: "roots",
                  surface: "result_guest_prompt",
                }
              : undefined
          }
        />

        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <SparklesIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <h3 className="text-base font-semibold text-foreground">
              خلاصة الجذور والموازين الصرفية
            </h3>
          </div>

          <div className="flex flex-col gap-3">
            {entries.map((entry, idx) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2 rounded-lg border border-border/70 bg-background p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">
                      المرحلة <bdi className="tabular-nums">{idx + 1}</bdi>
                    </Badge>
                    <span className="text-sm font-bold text-foreground">
                      الجذر: {formatRootDisplay(entry.root)}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {STAGE_DIFFICULTY_LABELS[entry.difficulty]}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {entry.meaning}
                </p>
                <ul className="flex flex-wrap gap-1.5 pt-1">
                  {entry.derivatives.map((deriv) => (
                    <li
                      key={deriv.word}
                      className="rounded-md border border-primary/25 bg-primary/5 px-2.5 py-1 text-xs text-foreground"
                    >
                      <span className="font-semibold">{deriv.word}</span>{" "}
                      <span className="text-muted-foreground">({deriv.pattern})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">
            المرحلة{" "}
            <bdi dir="ltr" className="tabular-nums">
              {sessionState.stageIndex + 1} / {ROOTS_STAGES_PER_SESSION}
            </bdi>
          </span>
          <Badge variant="secondary" className="text-xs">
            {STAGE_DIFFICULTY_LABELS[activeStage.difficulty]}
          </Badge>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs font-medium text-muted-foreground">
            المشتقّات:{" "}
            <bdi dir="ltr" className="font-semibold text-foreground tabular-nums">
              {sessionState.foundWordsInCurrentStage.length} / {ROOTS_DERIVATIONS_PER_STAGE}
            </bdi>
          </span>

          <div
            aria-label={`الأرواح المتبقية: ${sessionState.livesRemaining} من ${ROOTS_MAX_LIVES}`}
            className="flex items-center gap-1"
          >
            {Array.from({ length: ROOTS_MAX_LIVES }, (_, index) => {
              const alive = index < sessionState.livesRemaining;
              return (
                <HeartIcon
                  key={index}
                  className={cn(
                    "size-4",
                    alive
                      ? "fill-primary text-primary"
                      : "text-muted-foreground/35",
                  )}
                  aria-hidden="true"
                />
              );
            })}
          </div>
        </div>
      </div>

      <section
        aria-label="الجذر المستهدف"
        className="flex flex-col items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-4 py-5 text-center"
      >
        <span className="text-xs font-semibold text-primary">الجذر الثلاثي المستهدف</span>
        <div className="flex items-center gap-2" dir="rtl">
          {activeStage.root.map((letter, idx) => (
            <span
              key={`${letter}-${idx}`}
              className="inline-flex size-12 items-center justify-center rounded-xl border border-primary/30 bg-background text-2xl font-bold text-foreground shadow-xs"
            >
              {letter}
            </span>
          ))}
        </div>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          {activeStage.meaning}
        </p>
      </section>

      <div
        role="group"
        aria-label="شبكة الكلمات التسع"
        className="grid grid-cols-3 gap-2.5 sm:gap-3"
      >
        {activeWords.map((word) => {
          const feedback = sessionState.feedbackByWordInStage[word];
          const picked = feedback !== undefined;
          const isCorrect = picked && feedback.isDerivative;
          const isWrong = picked && !feedback.isDerivative;

          return (
            <button
              key={word}
              type="button"
              disabled={picked}
              aria-pressed={picked}
              onClick={() => handleWordTap(word)}
              className={cn(
                "flex min-h-20 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 text-center outline-none motion-safe:transition-[background-color,border-color,transform] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                !picked &&
                  "border-border bg-card text-foreground active:scale-[0.98] [@media(hover:hover)_and_(pointer:fine)]:hover:border-primary/45 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/5",
                isCorrect && "border-primary bg-primary/12 text-foreground",
                isWrong && "border-destructive/50 bg-destructive/10 text-destructive",
              )}
            >
              <div className="flex items-center gap-1.5">
                {isCorrect ? (
                  <CheckCircle2Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                ) : isWrong ? (
                  <XCircleIcon className="size-4 shrink-0 text-destructive" aria-hidden="true" />
                ) : null}
                <span className="text-base font-bold leading-snug sm:text-lg">
                  {word}
                </span>
              </div>

              {picked ? (
                <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                  {feedback.detail}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <p
        aria-live="polite"
        className="min-h-6 text-center text-xs leading-relaxed text-muted-foreground sm:text-sm"
      >
        {lastFeedbackText ?? "اختر الكلمات الخمس المشتقّة من الجذر أعلاه."}
      </p>
    </div>
  );
}
