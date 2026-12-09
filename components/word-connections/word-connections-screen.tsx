"use client";

import { useEffect, useRef, useState } from "react";
import {
  CircleCheckIcon,
  CircleXIcon,
  LayersIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { CreateDuelPanel } from "@/components/challenges/create-duel-panel";
import { DailyGroupBand } from "@/components/daily/daily-group-band";
import { DifficultyLegend } from "@/components/difficulty-legend";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { HowToPlayDialog } from "@/components/how-to-play-dialog";
import { ShareResultButton } from "@/components/share-result-button";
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
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError, type GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import { MAX_DAILY_MISTAKES, type DailyGameState } from "@/lib/game/daily-connections";
import type { Difficulty, Puzzle } from "@/lib/game/schemas";
import { buildWordConnectionsShareText, formatElapsedTime } from "@/lib/game/share";
import {
  requestGuestStartToken,
  useGuestPreparedClaim,
} from "@/lib/hooks/use-guest-claim-flow";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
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
  readonly guestStartToken: string | null;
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

function WordConnectionsResultView({
  completed,
  round,
  signedIn,
  finishPending,
  finishFailureCode,
  canClaim,
  potential,
  achievementCatalog,
  onSignInClick,
  onRetryFinish,
  onLoadNewPuzzle,
}: {
  readonly completed: CompletedRun;
  readonly round: number;
  readonly signedIn: boolean;
  readonly finishPending: boolean;
  readonly finishFailureCode: GamePostErrorCode | null;
  readonly canClaim: boolean;
  readonly potential: ReturnType<typeof computeGuestPotentialReward> | null;
  readonly achievementCatalog?: ReturnType<typeof useMe>["data"] extends infer D
    ? D extends { readonly achievements?: infer A }
      ? A
      : never
    : never;
  readonly onSignInClick: React.MouseEventHandler<HTMLAnchorElement>;
  readonly onRetryFinish: () => void;
  readonly onLoadNewPuzzle: (puzzleId: string) => void;
}) {
  const won = completed.outcome === "win";
  const headingRef = useFocusOnTransition(
    true,
    `wc-result:${completed.puzzleId}:${round}`,
  );
  useCelebrationConfetti(won);

  return (
    <WordConnectionsSurface wide aria-label="نتيجة الربط اللغوي">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          الربط اللغوي
        </h1>
        <Badge variant={won ? "secondary" : "destructive"} className="h-7 px-3 text-sm">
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

          <GameProgressionSummary
            signedIn={signedIn}
            summary={completed.summary}
            finishPending={finishPending}
            finishFailure={
              finishFailureCode !== null ? { code: finishFailureCode } : null
            }
            onRetryFinish={completed.sessionToken !== null ? onRetryFinish : undefined}
            signInHref="/signin?next=/word-connections"
            showGuestSignInCta
            guestConversion={
              potential !== null
                ? {
                    potentialXp: potential.totalPotentialXp,
                    challengeBonusXp: potential.dailyChallengeBonusXp,
                    embedded: true,
                    game: "word_connections",
                    action: canClaim ? "claim_and_signin" : "signin",
                    extraNote: canClaim
                      ? "تُحفظ نتيجة هذه الجولة تلقائيًا عند تسجيل الدخول خلال 15 دقيقة."
                      : undefined,
                    onSignInClick: canClaim ? onSignInClick : undefined,
                  }
                : undefined
            }
            achievementCatalog={achievementCatalog}
          />

          <div className="flex flex-wrap justify-start gap-2 pt-1">
            <Button
              type="button"
              size="lg"
              className="h-11 min-w-32"
              onClick={() => onLoadNewPuzzle(completed.puzzleId)}
            >
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              لغز جديد
            </Button>
            <ShareResultButton
              game="word_connections"
              variant="outline"
              label="شارك النتيجة"
              className="h-11 min-w-32"
              buildText={() =>
                buildWordConnectionsShareText({
                  guesses: completed.guesses,
                  mistakes: completed.mistakes,
                  timeMs: completed.elapsedMs,
                  siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
                })
              }
            />
            <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
              <Link href="/">الصفحة الرئيسية</Link>
            </Button>
          </div>

          <CreateDuelPanel
            signedIn={signedIn}
            payload={{
              game: "word_connections",
              puzzle_id: completed.puzzleId,
              outcome: completed.outcome,
              mistakes: completed.mistakes,
              time_ms: completed.elapsedMs,
            }}
          />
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

export function WordConnectionsScreen() {
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const riyadhToday = useRiyadhToday();

  const [round, setRound] = useState(0);
  const [excludeId, setExcludeId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<CompletedRun | null>(null);
  const [boardHasProgress, setBoardHasProgress] = useState(false);
  const [confirmNewPuzzleId, setConfirmNewPuzzleId] = useState<string | null>(null);
  const [guestStartTokens, setGuestStartTokens] = useState<Record<string, string>>({});
  const startedKeyRef = useRef<string | null>(null);
  const requestedGuestKeysRef = useRef<Set<string>>(new Set());

  const query = useWordConnectionsNext(round, excludeId, {
    enabled: completed === null,
  });
  const finish = useWordConnectionsFinish();
  const loadedPuzzleId = query.data?.puzzle.id ?? null;

  useEffect(() => {
    if (completed !== null || loadedPuzzleId === null) {
      return;
    }
    const startKey = `${round}:${loadedPuzzleId}:${signedIn ? "auth" : "guest"}`;
    if (startedKeyRef.current !== startKey) {
      startedKeyRef.current = startKey;
      trackGameStarted({ game: "word_connections", signedIn });
    }

    if (!signedIn && !requestedGuestKeysRef.current.has(startKey)) {
      requestedGuestKeysRef.current.add(startKey);
      let cancelled = false;
      void requestGuestStartToken({
        game: "word_connections",
        puzzle_id: loadedPuzzleId,
      }).then((token) => {
        if (!cancelled && token !== null) {
          setGuestStartTokens((current) => ({ ...current, [startKey]: token }));
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [completed, loadedPuzzleId, round, signedIn]);

  const activeStartKey =
    loadedPuzzleId !== null
      ? `${round}:${loadedPuzzleId}:${signedIn ? "auth" : "guest"}`
      : null;
  const activeGuestStartToken =
    completed !== null
      ? completed.guestStartToken
      : activeStartKey !== null
        ? (guestStartTokens[activeStartKey] ?? null)
        : null;

  const claimKey =
    completed !== null
      ? `wc:${round}:${completed.puzzleId}:${completed.elapsedMs}`
      : "idle";
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: completed !== null && !signedIn && activeGuestStartToken !== null,
    game: "word_connections",
    claimKey,
    signInHref: "/signin?next=/word-connections",
    buildSubmission: () =>
      completed === null || activeGuestStartToken === null
        ? null
        : {
            game: "word_connections",
            guest_start_token: activeGuestStartToken,
            puzzle_id: completed.puzzleId,
            outcome: completed.outcome,
            mistakes: completed.mistakes,
            elapsed_ms: completed.elapsedMs,
            guesses: completed.guesses.map((row) => [...row]),
          },
  });

  const handleLoadNewPuzzle = (currentId: string | null) => {
    finish.reset();
    setBoardHasProgress(false);
    setConfirmNewPuzzleId(null);
    setCompleted(null);
    setExcludeId(currentId);
    setRound((value) => value + 1);
  };

  const requestNewPuzzle = (currentId: string) => {
    if (boardHasProgress) {
      setConfirmNewPuzzleId(currentId);
      return;
    }
    handleLoadNewPuzzle(currentId);
  };

  const handleComplete = (
    puzzleId: string,
    puzzle: Puzzle,
    sessionToken: string | null,
    guestStartToken: string | null,
  ) => {
    return (attempt: DailyGameState, elapsedMs: number) => {
      const outcome = attempt.status === "won" ? "win" : "loss";

      trackGameFinished({
        game: "word_connections",
        signedIn,
        result: outcome === "win" ? "won" : "lost",
        mistakes: attempt.mistakes,
        timeMs: elapsedMs,
      });
      markPwaGameCompleted();

      setCompleted({
        puzzleId,
        puzzle,
        sessionToken,
        guestStartToken,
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

  if (completed !== null) {
    const finishFailureCode: GamePostErrorCode | null =
      finish.isError && finish.error instanceof GamePostError
        ? finish.error.code
        : null;
    const potential = !signedIn
      ? computeGuestPotentialReward(
          {
            game: "word_connections",
            outcome: completed.outcome,
            mistakes: completed.mistakes,
          },
          riyadhToday,
        )
      : null;

    return (
      <WordConnectionsResultView
        completed={completed}
        round={round}
        signedIn={signedIn}
        finishPending={finish.isPending}
        finishFailureCode={finishFailureCode}
        canClaim={canClaim}
        potential={potential}
        achievementCatalog={me.data?.achievements}
        onSignInClick={handleSignInClick}
        onRetryFinish={() => {
          if (completed.sessionToken === null) {
            return;
          }
          finish.mutate(
            {
              puzzle_id: completed.puzzleId,
              outcome: completed.outcome,
              mistakes: completed.mistakes,
              elapsed_ms: completed.elapsedMs,
              guesses: completed.guesses.map((row) => [...row]),
              session_token: completed.sessionToken,
            },
            {
              onSuccess: (nextSummary) => {
                setCompleted((current) =>
                  current ? { ...current, summary: nextSummary } : current,
                );
              },
            },
          );
        }}
        onLoadNewPuzzle={handleLoadNewPuzzle}
      />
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
        <div className="flex flex-wrap items-center gap-2">
          <HowToPlayDialog game="word_connections" />
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 shrink-0 px-3"
            disabled={query.isFetching}
            onClick={() => requestNewPuzzle(data.puzzle.id)}
          >
            <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
            لغز جديد
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
          </p>
          <DifficultyLegend />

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
          onProgressChange={({ hasProgress }) =>
            setBoardHasProgress(Boolean(hasProgress))
          }
          onComplete={handleComplete(
            data.puzzle.id,
            data.puzzle.payload,
            data.session_token ?? null,
            activeGuestStartToken,
          )}
        />
      </div>

      <ConfirmActionDialog
        open={confirmNewPuzzleId !== null}
        title="بدء لغز جديد؟"
        description="ستفقد تقدمك الحالي في هذا اللغز عند الانتقال إلى لغز جديد."
        confirmLabel="لغز جديد"
        confirmVariant="destructive"
        onOpenChange={(open) => {
          if (!open) {
            setConfirmNewPuzzleId(null);
          }
        }}
        onConfirm={() => {
          if (confirmNewPuzzleId !== null) {
            handleLoadNewPuzzle(confirmNewPuzzleId);
          }
        }}
      />
    </WordConnectionsSurface>
  );
}
