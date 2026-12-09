"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2Icon,
  ClockIcon,
  EqualIcon,
  RotateCcwIcon,
  SwordsIcon,
  TriangleAlertIcon,
  TrophyIcon,
  Undo2Icon,
  ZapIcon,
} from "lucide-react";
import Link from "next/link";

import { ArabicCount } from "@/components/arabic-count";
import { CreateDuelPanel } from "@/components/challenges/create-duel-panel";
import { DifficultyLegend } from "@/components/difficulty-legend";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { LogicCluesList } from "@/components/logic-grid/logic-clues-list";
import { LogicPairTable } from "@/components/logic-grid/logic-pair-table";
import { BlitzPlayStage } from "@/components/speed-blitz/blitz-play-stage";
import { SudokuBoard } from "@/components/sudoku/sudoku-board";
import { SudokuKeypad } from "@/components/sudoku/sudoku-keypad";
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
import { Spinner } from "@/components/ui/spinner";
import { WordConnectionsBoard } from "@/components/word-connections/word-connections-board";
import {
  trackDuelCompleted,
  trackDuelOpened,
} from "@/lib/analytics/track-analytics-event";
import {
  verifyFriendChallengeResponseSchema,
  type CreateFriendChallengeRequest,
  type LoadedFriendChallenge,
} from "@/lib/api/friend-challenges-schemas";
import {
  GamePostError,
  getGamePostMessage,
  postGameJson,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { DailyGameState } from "@/lib/game/daily-connections";
import {
  compareDuelResults,
  formatDuelBenchmarkSummary,
  FRIEND_CHALLENGE_GAME_LABELS,
  type FriendChallengeMetrics,
} from "@/lib/game/friend-challenge";
import {
  countLogicPrimaryProgress,
  createLogicBoardState,
  evaluateLogicBoardHints,
  extractLogicPrimaryMapping,
  isLogicBoardValidComplete,
  listLogicCategoryPairs,
  logicPairKey,
  resetLogicBoard,
  toggleLogicBoardCell,
  undoLogicBoardMove,
  type LogicGridBoardState,
} from "@/lib/game/logic-grid-board";
import {
  applyBlitzAnswerAck,
  beginBlitzAnswer,
  calculateBlitzAccuracy,
  cancelBlitzAnswerPending,
  createBlitzRunSession,
  finishBlitzRunSession,
  type BlitzRunSessionState,
} from "@/lib/game/speed-blitz-run";
import {
  applySudokuKeypadDigit,
  clearSudokuCell,
  countSudokuRemainingCells,
  createSudokuBoardState,
  isSudokuBoardFilled,
  isSudokuBoardValidComplete,
  resetSudokuBoard,
  selectSudokuCell,
  supportsSudokuNotes,
  toggleSudokuNotesMode,
  undoSudokuMove,
  type SudokuBoardState,
} from "@/lib/game/sudoku-board";
import { isCellEditable } from "@/lib/game/sudoku-core";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { useLogicSubmit } from "@/lib/logic/use-logic-submit";
import {
  useBlitzAnswer,
  useBlitzFinish,
  useBlitzStart,
} from "@/lib/speed-blitz/use-blitz-run";
import { useSudokuSubmit } from "@/lib/sudoku/use-sudoku-submit";
import { useWordConnectionsFinish } from "@/lib/word-connections/use-word-connections-finish";
import { playPuzzleCue, unlockPuzzleAudio } from "@/lib/audio/puzzle-sound";

interface CompletedDuelState {
  readonly challengerMetrics: FriendChallengeMetrics;
  readonly summary: GameResultSummary | null;
  readonly ownDuelPayload: CreateFriendChallengeRequest | null;
  readonly xpLockedNote?: string;
}

function DuelTopBanner({
  challenge,
}: {
  readonly challenge: LoadedFriendChallenge;
}) {
  const gameLabel = FRIEND_CHALLENGE_GAME_LABELS[challenge.game];
  const benchmark = formatDuelBenchmarkSummary(
    challenge.game,
    challenge.creatorMetrics,
  );

  return (
    <header className="flex flex-col gap-3 rounded-xl border border-primary/35 bg-primary/5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="default" className="h-7 px-3 text-xs">
          <SwordsIcon aria-hidden="true" />
          تحدّي صديق · {gameLabel}
        </Badge>
        <span className="inline-flex items-center gap-1 text-xs leading-relaxed text-muted-foreground">
          <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
          رابط التحدّي المباشر
        </span>
      </div>

      <h1 className="text-xl font-bold leading-snug break-words text-foreground sm:text-2xl">
        <bdi dir="auto">{challenge.creatorDisplayName}</bdi> يتحداك في {gameLabel}
      </h1>

      <p className="text-sm leading-relaxed text-muted-foreground">
        النتيجة المطلوب تجاوزها:{" "}
        <span className="font-semibold text-foreground">{benchmark}</span>.
      </p>
    </header>
  );
}

function DuelComparisonCard({
  challenge,
  completed,
  signedIn,
  finishPending,
  finishFailureCode,
  round,
  onReplay,
}: {
  readonly challenge: LoadedFriendChallenge;
  readonly completed: CompletedDuelState;
  readonly signedIn: boolean;
  readonly finishPending: boolean;
  readonly finishFailureCode: GamePostErrorCode | null;
  readonly round: number;
  readonly onReplay: () => void;
}) {
  const me = useMe();
  const comparison = compareDuelResults({
    game: challenge.game,
    creatorDisplayName: challenge.creatorDisplayName,
    creatorMetrics: challenge.creatorMetrics,
    challengerMetrics: completed.challengerMetrics,
  });

  const headingRef = useFocusOnTransition(true, `duel-result:${challenge.code}:${round}`);
  useCelebrationConfetti(comparison.winner === "challenger");

  const trackedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${challenge.code}:${round}`;
    if (trackedKeyRef.current === key) {
      return;
    }
    trackedKeyRef.current = key;
    trackDuelCompleted({
      game: challenge.game,
      outcome: comparison.winner,
      signedIn,
    });
  }, [challenge.code, challenge.game, comparison.winner, round, signedIn]);

  return (
    <section
      aria-label="نتيجة التحدّي المباشر"
      className="flex flex-col gap-5 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {comparison.winner === "challenger" ? (
            <TrophyIcon className="size-6 shrink-0 text-primary" aria-hidden="true" />
          ) : comparison.winner === "tie" ? (
            <EqualIcon className="size-6 shrink-0 text-primary" aria-hidden="true" />
          ) : (
            <SwordsIcon
              className="size-6 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          )}
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-bold leading-snug text-foreground outline-none sm:text-2xl"
          >
            {comparison.headline}
          </h2>
        </div>

        <Badge
          variant={comparison.winner === "challenger" ? "default" : "secondary"}
          className="h-7 px-3 text-xs"
        >
          {comparison.winner === "challenger"
            ? "فوز"
            : comparison.winner === "tie"
              ? "تعادل"
              : "جولة ثانية؟"}
        </Badge>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        {comparison.subtitle}
      </p>

      <div className="overflow-hidden rounded-xl border bg-background">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground">
              <th scope="col" className="px-3 py-2.5 text-start">
                المقياس
              </th>
              <th scope="col" className="px-3 py-2.5 text-center text-primary">
                أنت
              </th>
              <th scope="col" className="px-3 py-2.5 text-center">
                <bdi dir="auto">{challenge.creatorDisplayName}</bdi>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {comparison.rows.map((row) => (
              <tr key={row.label}>
                <th
                  scope="row"
                  className="px-3 py-2.5 text-start font-medium text-muted-foreground"
                >
                  {row.label}
                </th>
                <td className="px-3 py-2.5 text-center font-semibold text-foreground">
                  <bdi className="tabular-nums">{row.challengerValue}</bdi>
                </td>
                <td className="px-3 py-2.5 text-center font-medium text-muted-foreground">
                  <bdi className="tabular-nums">{row.creatorValue}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {completed.xpLockedNote && (
        <Alert>
          <CheckCircle2Icon aria-hidden="true" />
          <AlertTitle>{completed.xpLockedNote}</AlertTitle>
        </Alert>
      )}

      <GameProgressionSummary
        signedIn={signedIn}
        summary={completed.summary}
        finishPending={finishPending}
        finishFailure={finishFailureCode !== null ? { code: finishFailureCode } : null}
        signInHref={`/signin?next=${encodeURIComponent(`/c/${challenge.code}`)}`}
        showGuestSignInCta
        achievementCatalog={me.data?.achievements}
      />

      {completed.ownDuelPayload !== null && (
        <CreateDuelPanel
          signedIn={signedIn}
          payload={completed.ownDuelPayload}
          buttonLabel="أرسل تحدّيك بنتيجتك"
        />
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="lg" className="h-11 min-w-32" onClick={onReplay}>
          <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
          أعد التحدّي
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </section>
  );
}

function WordConnectionsDuelRunner({
  challenge,
  signedIn,
  round,
  onFinished,
}: {
  readonly challenge: Extract<LoadedFriendChallenge, { game: "word_connections" }>;
  readonly signedIn: boolean;
  readonly round: number;
  readonly onFinished: (state: CompletedDuelState) => void;
}) {
  const finish = useWordConnectionsFinish();

  const handleComplete = (attempt: DailyGameState, elapsedMs: number) => {
    const outcome = attempt.status === "won" ? "win" : "loss";
    const challengerMetrics = {
      outcome,
      mistakes: attempt.mistakes,
      timeMs: elapsedMs,
    } as const;

    const ownDuelPayload: CreateFriendChallengeRequest = {
      game: "word_connections",
      puzzle_id: challenge.puzzle.id,
      outcome,
      mistakes: attempt.mistakes,
      time_ms: elapsedMs,
    };

    if (!signedIn || challenge.session_token === null || round > 0) {
      onFinished({
        challengerMetrics,
        summary: null,
        ownDuelPayload,
      });
      return;
    }

    finish.mutate(
      {
        puzzle_id: challenge.puzzle.id,
        outcome,
        mistakes: attempt.mistakes,
        elapsed_ms: elapsedMs,
        guesses: attempt.guesses.map((row) => [...row]),
        session_token: challenge.session_token,
      },
      {
        onSuccess: (summary) => {
          onFinished({
            challengerMetrics,
            summary,
            ownDuelPayload,
          });
        },
        onError: () => {
          onFinished({
            challengerMetrics,
            summary: null,
            ownDuelPayload,
          });
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <DifficultyLegend />
      <WordConnectionsBoard
        key={`duel-wc-${challenge.code}-${round}`}
        puzzle={challenge.puzzle}
        onComplete={handleComplete}
      />
    </div>
  );
}

function SudokuDuelRunner({
  challenge,
  signedIn,
  round,
  onFinished,
}: {
  readonly challenge: Extract<LoadedFriendChallenge, { game: "sudoku" }>;
  readonly signedIn: boolean;
  readonly round: number;
  readonly onFinished: (state: CompletedDuelState) => void;
}) {
  const [board, setBoard] = useState<SudokuBoardState>(() =>
    createSudokuBoardState({
      challengeToken: challenge.puzzle.challenge_token,
      size: challenge.puzzle.size,
      givens: challenge.puzzle.payload.givens,
    }),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [verifyPending, setVerifyPending] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const submit = useSudokuSubmit();

  const noteStart = useCallback(() => {
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now();
    }
  }, []);

  const handleSubmit = async () => {
    if (!isSudokuBoardFilled(board)) {
      return;
    }
    unlockPuzzleAudio();
    if (!isSudokuBoardValidComplete(board)) {
      playPuzzleCue("mistake");
      setValidationError(
        "تحتوي الشبكة على أرقام متكررة. راجع الخانات المُعلّمة ثم أعد الإرسال.",
      );
      return;
    }

    const elapsedMs =
      startedAtRef.current === null
        ? 0
        : Math.max(0, Date.now() - startedAtRef.current);
    const challengerMetrics = {
      size: board.size,
      timeMs: elapsedMs,
    } as const;
    const ownDuelPayload: CreateFriendChallengeRequest = {
      game: "sudoku",
      challenge_token: board.challengeToken,
      solution: [...board.grid],
      time_ms: elapsedMs,
    };

    if (signedIn && challenge.canRecordXp && round === 0) {
      submit.mutate(
        { challenge_token: board.challengeToken, solution: board.grid },
        {
          onSuccess: (summary) => {
            playPuzzleCue("solve");
            onFinished({
              challengerMetrics,
              summary,
              ownDuelPayload,
            });
          },
          onError: (error) => {
            const code = error instanceof GamePostError ? error.code : "INTERNAL_ERROR";
            setValidationError(getGamePostMessage(code));
          },
        },
      );
      return;
    }

    setVerifyPending(true);
    setValidationError(null);
    try {
      const checked = await postGameJson(
        `/api/challenges/${challenge.code}/verify`,
        {
          game: "sudoku",
          challenge_token: board.challengeToken,
          solution: [...board.grid],
        },
        verifyFriendChallengeResponseSchema,
      );
      if (!checked.valid) {
        playPuzzleCue("mistake");
        setValidationError("الحل المُرسل غير مطابق للحل الصحيح.");
        return;
      }
      playPuzzleCue("solve");
      const xpLockedNote =
        signedIn && !challenge.canRecordXp
          ? `تم التحقّق من حلّك في التحدّي! لفتح نقاط الخبرة لشبكة ${board.size}×${board.size}، أكمل المستويات السابقة أوّلًا.`
          : undefined;
      onFinished({
        challengerMetrics,
        summary: null,
        ownDuelPayload,
        xpLockedNote,
      });
    } catch (error) {
      const code = error instanceof GamePostError ? error.code : "INTERNAL_ERROR";
      setValidationError(getGamePostMessage(code));
    } finally {
      setVerifyPending(false);
    }
  };

  const canEditSelected =
    board.selectedIndex !== null && isCellEditable(board.givens, board.selectedIndex);
  const canToggleNoteOnSelected =
    canEditSelected &&
    board.selectedIndex !== null &&
    (board.grid[board.selectedIndex] ?? 0) === 0;
  const canClearSelected =
    canEditSelected &&
    board.selectedIndex !== null &&
    ((board.grid[board.selectedIndex] ?? 0) !== 0 ||
      (board.notes[board.selectedIndex]?.length ?? 0) > 0);
  const remainingCells = countSudokuRemainingCells(board);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-3">
        <SudokuBoard
          board={board}
          onSelectCell={(index) => {
            noteStart();
            unlockPuzzleAudio();
            playPuzzleCue("tap");
            setBoard((curr) => selectSudokuCell(curr, index));
          }}
          onMoveSelection={(next) => {
            noteStart();
            setBoard(next);
          }}
          onEnterDigit={(digit) => {
            noteStart();
            unlockPuzzleAudio();
            setValidationError(null);
            setBoard((curr) => applySudokuKeypadDigit(curr, digit));
          }}
          onClearCell={() => {
            noteStart();
            setValidationError(null);
            setBoard((curr) => clearSudokuCell(curr));
          }}
          onToggleNotesMode={() => {
            if (!supportsSudokuNotes(board.size)) {
              return;
            }
            noteStart();
            setBoard((curr) => toggleSudokuNotesMode(curr));
          }}
        />
        <p aria-live="polite" className="text-center text-sm leading-relaxed text-muted-foreground">
          {isSudokuBoardFilled(board) ? (
            "الشبكة مكتملة — جاهزة للإرسال."
          ) : (
            <>
              متبقّى <ArabicCount count={remainingCells} unit="emptyCell" />.
            </>
          )}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {validationError !== null && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{validationError}</AlertTitle>
          </Alert>
        )}

        <SudokuKeypad
          size={board.size}
          notesMode={board.notesMode}
          canEditSelected={canEditSelected}
          canToggleNoteOnSelected={canToggleNoteOnSelected}
          canClearSelected={canClearSelected}
          canUndo={board.history.length > 0}
          canReset={board.grid.some((value, idx) => value !== board.givens[idx])}
          canSubmit={isSudokuBoardFilled(board)}
          submitPending={submit.isPending || verifyPending}
          hasSubmitError={validationError !== null}
          onDigit={(digit) => {
            noteStart();
            setValidationError(null);
            setBoard((curr) => applySudokuKeypadDigit(curr, digit));
          }}
          onToggleNotesMode={() => {
            if (supportsSudokuNotes(board.size)) {
              noteStart();
              setBoard((curr) => toggleSudokuNotesMode(curr));
            }
          }}
          onClear={() => {
            noteStart();
            setValidationError(null);
            setBoard((curr) => clearSudokuCell(curr));
          }}
          onUndo={() => {
            noteStart();
            setValidationError(null);
            setBoard((curr) => undoSudokuMove(curr));
          }}
          onReset={() => {
            noteStart();
            setValidationError(null);
            setBoard((curr) => resetSudokuBoard(curr));
          }}
          onSubmit={() => void handleSubmit()}
        />
      </div>
    </div>
  );
}

function LogicGridDuelRunner({
  challenge,
  signedIn,
  round,
  onFinished,
}: {
  readonly challenge: Extract<LoadedFriendChallenge, { game: "logic_grid" }>;
  readonly signedIn: boolean;
  readonly round: number;
  readonly onFinished: (state: CompletedDuelState) => void;
}) {
  const [board, setBoard] = useState<LogicGridBoardState>(() =>
    createLogicBoardState({
      id: challenge.puzzle.id,
      size: challenge.puzzle.size,
      payload: challenge.puzzle.payload,
    }),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [verifyPending, setVerifyPending] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const submit = useLogicSubmit();

  const noteStart = useCallback(() => {
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now();
    }
  }, []);

  const {
    hints,
    mapping,
    remainingMatches,
    conflictingCellSet,
    solvedPairSet,
  } = useMemo(() => {
    const computedHints = evaluateLogicBoardHints(board);
    const computedMapping = extractLogicPrimaryMapping(board);
    const progress = countLogicPrimaryProgress(board);
    return {
      hints: computedHints,
      mapping: computedMapping,
      remainingMatches: progress.total - progress.completed,
      conflictingCellSet: new Set(computedHints.allConflictingCells),
      solvedPairSet: new Set(computedHints.solvedPairKeys),
    };
  }, [board]);

  const pairs = useMemo(() => listLogicCategoryPairs(board.size), [board.size]);

  const handleSubmit = async () => {
    if (mapping === null) {
      return;
    }
    if (!isLogicBoardValidComplete(board)) {
      playPuzzleCue("mistake");
      setValidationError(
        "الربط الحالي يخالف أحد المعطيات أو يحتوي تعارضًا بين الجداول.",
      );
      return;
    }

    const elapsedMs =
      startedAtRef.current === null
        ? 0
        : Math.max(0, Date.now() - startedAtRef.current);
    const challengerMetrics = {
      size: board.size,
      title: challenge.puzzle.payload.title,
      timeMs: elapsedMs,
    } as const;
    const ownDuelPayload: CreateFriendChallengeRequest = {
      game: "logic_grid",
      puzzle_id: board.puzzleId,
      mapping,
      time_ms: elapsedMs,
    };

    if (signedIn && round === 0) {
      submit.mutate(
        { puzzle_id: board.puzzleId, mapping },
        {
          onSuccess: (summary) => {
            playPuzzleCue("win");
            onFinished({
              challengerMetrics,
              summary,
              ownDuelPayload,
            });
          },
          onError: (error) => {
            const code = error instanceof GamePostError ? error.code : "INTERNAL_ERROR";
            setValidationError(getGamePostMessage(code));
          },
        },
      );
      return;
    }

    setVerifyPending(true);
    setValidationError(null);
    try {
      const checked = await postGameJson(
        `/api/challenges/${challenge.code}/verify`,
        {
          game: "logic_grid",
          puzzle_id: board.puzzleId,
          mapping,
        },
        verifyFriendChallengeResponseSchema,
      );
      if (!checked.valid) {
        playPuzzleCue("mistake");
        setValidationError("الحل المُرسل غير مطابق للحل الصحيح.");
        return;
      }
      playPuzzleCue("win");
      onFinished({
        challengerMetrics,
        summary: null,
        ownDuelPayload,
      });
    } catch (error) {
      const code = error instanceof GamePostError ? error.code : "INTERNAL_ERROR";
      setValidationError(getGamePostMessage(code));
    } finally {
      setVerifyPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold leading-snug text-foreground">
          {challenge.puzzle.payload.title}
        </h2>
        <Badge variant="secondary" className="tabular-nums">
          <bdi>
            {board.size}×{board.size}
          </bdi>
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-3 lg:sticky lg:top-4">
          <LogicCluesList
            clues={board.clues}
            violatedIndices={hints.violatedClueIndices}
            collapsibleOnMobile
          />
        </div>

        <div className="flex flex-col gap-4">
          {pairs.map(({ catA, catB }) => {
            const pairKey = logicPairKey(catA, catB);
            const grid = board.tables[pairKey] ?? [];
            return (
              <LogicPairTable
                key={pairKey}
                size={board.size}
                catA={catA}
                catB={catB}
                categoryA={board.categories[catA]!}
                categoryB={board.categories[catB]!}
                grid={grid}
                conflictingCells={conflictingCellSet}
                isPairSolved={solvedPairSet.has(pairKey)}
                onToggleCell={(itemA, itemB) => {
                  noteStart();
                  setValidationError(null);
                  playPuzzleCue("tap");
                  setBoard((curr) =>
                    toggleLogicBoardCell(curr, catA, itemA, catB, itemB),
                  );
                }}
              />
            );
          })}

          {validationError !== null && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{validationError}</AlertTitle>
            </Alert>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3.5">
            <span className="text-sm text-muted-foreground">
              {mapping !== null ? (
                "اكتمل التحديد — جاهز للإرسال."
              ) : (
                <>
                  متبقّى <ArabicCount count={remainingMatches} unit="match" />.
                </>
              )}
            </span>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-11"
                disabled={board.history.length === 0}
                onClick={() => {
                  noteStart();
                  setBoard((curr) => undoLogicBoardMove(curr));
                }}
              >
                <Undo2Icon aria-hidden="true" data-icon="inline-start" className="rtl:-scale-x-100" />
                تراجع
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-11"
                onClick={() => {
                  noteStart();
                  setValidationError(null);
                  setBoard((curr) => resetLogicBoard(curr));
                }}
              >
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                إعادة
              </Button>
              <Button
                type="button"
                size="lg"
                className="h-11 min-w-32"
                disabled={mapping === null || submit.isPending || verifyPending}
                onClick={() => void handleSubmit()}
              >
                {(submit.isPending || verifyPending) && (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                )}
                تحقّق من الحل
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SpeedBlitzDuelRunner({
  challenge,
  signedIn,
  onFinished,
}: {
  readonly challenge: Extract<LoadedFriendChallenge, { game: "speed_blitz" }>;
  readonly signedIn: boolean;
  readonly onFinished: (state: CompletedDuelState) => void;
}) {
  const startMutation = useBlitzStart();
  const answerMutation = useBlitzAnswer();
  const finishMutation = useBlitzFinish();

  const [session, setSession] = useState<BlitzRunSessionState | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [answerErrorCode, setAnswerErrorCode] = useState<GamePostErrorCode | null>(
    null,
  );
  const [finishing, setFinishing] = useState(false);

  const sessionRef = useRef<BlitzRunSessionState | null>(null);
  const guestTokenRef = useRef<string | null>(null);
  const inFlightAnswerRef = useRef<Promise<void> | null>(null);
  const closingStartedRef = useRef(false);

  const startMutateAsync = startMutation.mutateAsync;
  const answerMutateAsync = answerMutation.mutateAsync;
  const finishMutateAsync = finishMutation.mutateAsync;

  const handleStart = async () => {
    if (startMutation.isPending) {
      return;
    }
    setAnswerErrorCode(null);
    closingStartedRef.current = false;

    try {
      const started = await startMutateAsync({
        signedIn,
        challengeCode: challenge.code,
      });
      const created = createBlitzRunSession({
        mode: started.mode,
        runId: started.runId,
        questions: started.questions,
      });
      sessionRef.current = created;
      guestTokenRef.current = started.guestToken;
      setSession(created);
      setGuestToken(started.guestToken);
      playPuzzleCue("step");
    } catch {
      // Handled via startMutation.error.
    }
  };

  const finalizeRun = useCallback(
    async (endedEarly: boolean) => {
      if (closingStartedRef.current) {
        return;
      }
      closingStartedRef.current = true;
      setFinishing(true);

      if (inFlightAnswerRef.current !== null) {
        try {
          await inFlightAnswerRef.current;
        } catch {
          // Handled inside handleAnswer.
        }
      }

      const current = sessionRef.current;
      if (current === null) {
        setFinishing(false);
        return;
      }

      playPuzzleCue("blitzEnd");

      if (current.mode === "guest") {
        const finalSession = finishBlitzRunSession(current, { endedEarly });
        const finalGuestToken = guestTokenRef.current;
        setFinishing(false);
        onFinished({
          challengerMetrics: {
            score: finalSession.score,
            maxCombo: finalSession.maxCombo,
            accuracy: calculateBlitzAccuracy(finalSession.correct, finalSession.wrong),
            correct: finalSession.correct,
            wrong: finalSession.wrong,
          },
          summary: null,
          ownDuelPayload:
            finalGuestToken !== null
              ? { game: "speed_blitz", guest_token: finalGuestToken }
              : null,
        });
        return;
      }

      try {
        const closed = await finishMutateAsync({ runId: current.runId });
        setFinishing(false);
        onFinished({
          challengerMetrics: {
            score: closed.run.score,
            maxCombo: closed.run.maxCombo,
            accuracy: calculateBlitzAccuracy(closed.run.correct, closed.run.wrong),
            correct: closed.run.correct,
            wrong: closed.run.wrong,
          },
          summary: closed.progression,
          ownDuelPayload: { game: "speed_blitz", run_id: closed.run.runId },
        });
      } catch {
        const fallback = finishBlitzRunSession(current, { endedEarly });
        setFinishing(false);
        onFinished({
          challengerMetrics: {
            score: fallback.score,
            maxCombo: fallback.maxCombo,
            accuracy: calculateBlitzAccuracy(fallback.correct, fallback.wrong),
            correct: fallback.correct,
            wrong: fallback.wrong,
          },
          summary: null,
          ownDuelPayload: null,
        });
      }
    },
    [finishMutateAsync, onFinished],
  );

  const handleAnswer = (answer: string) => {
    const current = sessionRef.current;
    if (
      current === null ||
      current.status !== "playing" ||
      current.currentQuestion === null ||
      current.pendingQuestionId !== null ||
      closingStartedRef.current
    ) {
      return;
    }
    const question = current.currentQuestion;

    unlockPuzzleAudio();
    setAnswerErrorCode(null);
    const pendingSession = beginBlitzAnswer(current, question.id, answer);
    if (pendingSession === current) {
      return;
    }
    sessionRef.current = pendingSession;
    setSession(pendingSession);

    const req = answerMutateAsync({
      signedIn,
      runId: current.runId,
      guestToken: guestTokenRef.current,
      questionId: question.id,
      answer,
    })
      .then((outcome) => {
        if (outcome.nextGuestToken !== null) {
          guestTokenRef.current = outcome.nextGuestToken;
          setGuestToken(outcome.nextGuestToken);
        }
        playPuzzleCue(
          outcome.ack.correct ? "blitzCorrect" : "blitzWrong",
          outcome.ack.correct ? { combo: outcome.ack.combo } : undefined,
        );
        setSession((prev) => {
          if (prev === null) {
            return null;
          }
          const updated = applyBlitzAnswerAck(prev, outcome.ack);
          sessionRef.current = updated;
          return updated;
        });
      })
      .catch((error) => {
        const code = error instanceof GamePostError ? error.code : "INTERNAL_ERROR";
        setAnswerErrorCode(code);
        setSession((prev) => {
          if (prev === null) {
            return null;
          }
          const reverted = cancelBlitzAnswerPending(prev);
          sessionRef.current = reverted;
          return reverted;
        });
      });

    inFlightAnswerRef.current = req;
    void req.finally(() => {
      if (inFlightAnswerRef.current === req) {
        inFlightAnswerRef.current = null;
      }
    });
  };

  if (session === null) {
    const startErrorCode =
      startMutation.isError && startMutation.error instanceof GamePostError
        ? startMutation.error.code
        : startMutation.isError
          ? ("INTERNAL_ERROR" as const)
          : null;

    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <ZapIcon className="size-5 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-bold leading-snug text-foreground">
            جولة التحدّي السريع — <bdi className="tabular-nums">90</bdi> ثانية
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          ستحصل على الأسئلة نفسها تمامًا وبنفس الترتيب. استعد ثم ابدأ الجولة عندما تكون
          جاهزًا.
        </p>

        {startErrorCode !== null && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{getGamePostMessage(startErrorCode)}</AlertTitle>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="lg"
            className="h-11 min-w-36"
            disabled={startMutation.isPending}
            onClick={() => void handleStart()}
          >
            {startMutation.isPending ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <ZapIcon aria-hidden="true" data-icon="inline-start" />
            )}
            ابدأ التحدّي الآن
          </Button>
          <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
            <Link href="/speed-blitz">الوضع المعتاد</Link>
          </Button>
        </div>
      </div>
    );
  }

  void guestToken;
  return (
    <BlitzPlayStage
      run={session}
      answerPending={session.pendingQuestionId !== null}
      answerErrorCode={answerErrorCode}
      finishing={finishing}
      onAnswer={handleAnswer}
      onTimeUp={() => void finalizeRun(false)}
      onEndEarly={() => void finalizeRun(true)}
    />
  );
}

export function DuelScreen({
  initialChallenge,
  initialErrorCode,
}: {
  readonly initialChallenge: LoadedFriendChallenge | null;
  readonly initialErrorCode: GamePostErrorCode | null;
}) {
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const [round, setRound] = useState(0);
  const [completed, setCompleted] = useState<CompletedDuelState | null>(null);
  const openedRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialChallenge === null) {
      return;
    }
    if (openedRef.current === initialChallenge.code) {
      return;
    }
    openedRef.current = initialChallenge.code;
    trackDuelOpened({ game: initialChallenge.game, signedIn });
  }, [initialChallenge, signedIn]);

  if (initialChallenge === null) {
    const code = initialErrorCode ?? "CHALLENGE_NOT_FOUND";
    return (
      <section
        aria-label="حالة رابط التحدّي"
        className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 px-4 py-8"
      >
        <Empty className="border bg-card py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12">
              <SwordsIcon className="size-6" aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-lg font-bold">
              {code === "CHALLENGE_EXPIRED"
                ? "انتهت صلاحية رابط التحدّي"
                : "رابط التحدّي غير متاح"}
            </EmptyTitle>
            <EmptyDescription>{getGamePostMessage(code)}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild size="lg" className="h-11 min-w-32">
                <Link href="/daily">لغز اليوم</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
                <Link href="/">الصفحة الرئيسية</Link>
              </Button>
            </div>
          </EmptyContent>
        </Empty>
      </section>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
      <DuelTopBanner challenge={initialChallenge} />

      {completed !== null ? (
        <DuelComparisonCard
          challenge={initialChallenge}
          completed={completed}
          signedIn={signedIn}
          finishPending={false}
          finishFailureCode={null}
          round={round}
          onReplay={() => {
            setCompleted(null);
            setRound((value) => value + 1);
          }}
        />
      ) : initialChallenge.game === "word_connections" ? (
        <WordConnectionsDuelRunner
          key={`wc:${round}`}
          challenge={initialChallenge}
          signedIn={signedIn}
          round={round}
          onFinished={setCompleted}
        />
      ) : initialChallenge.game === "sudoku" ? (
        <SudokuDuelRunner
          key={`sudoku:${round}`}
          challenge={initialChallenge}
          signedIn={signedIn}
          round={round}
          onFinished={setCompleted}
        />
      ) : initialChallenge.game === "logic_grid" ? (
        <LogicGridDuelRunner
          key={`logic:${round}`}
          challenge={initialChallenge}
          signedIn={signedIn}
          round={round}
          onFinished={setCompleted}
        />
      ) : (
        <SpeedBlitzDuelRunner
          key={`blitz:${round}`}
          challenge={initialChallenge}
          signedIn={signedIn}
          onFinished={setCompleted}
        />
      )}
    </div>
  );
}
