"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRightIcon, CheckCircle2Icon, PlayIcon, XCircleIcon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { MatrixGrid } from "@/components/matrix/matrix-grid";
import {
  MatrixPhaseGrid,
  useMatrixPhaseTimers,
  type MatrixPlayPhase,
} from "@/components/matrix/matrix-play-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import type {
  DailyMatrixStage as DailyMatrixStageData,
  DailyStageOutcome,
} from "@/lib/game/daily-bundle";
import { isMatrixPatternMatch } from "@/lib/game/matrix";
import { useElapsedTimer } from "@/lib/hooks/use-elapsed-timer";

export function DailyMatrixStage({
  stage,
  continueLabel,
  onStageComplete,
  onProgressChange,
}: {
  readonly stage: DailyMatrixStageData;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
  readonly onProgressChange?: (info: {
    readonly mistakes: number;
    readonly resolved: boolean;
  }) => void;
}) {
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [phase, setPhase] = useState<
    "ready" | "breath" | "reveal" | "input" | "resolved"
  >("ready");
  const [selection, setSelection] = useState<readonly number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    onProgressChange?.({
      mistakes,
      resolved: phase === "resolved",
    });
  }, [mistakes, onProgressChange, phase]);
  const [retryNotice, setRetryNotice] = useState(false);
  const { noteInteraction, measureElapsedMs } = useElapsedTimer();
  const [finishedMs, setFinishedMs] = useState(0);

  const activePattern = stage.patterns[attemptIndex] ?? stage.patterns[0]!;
  const timerPhase: MatrixPlayPhase =
    phase === "breath" || phase === "reveal" || phase === "input" ? phase : "reveal";
  const handleBreathComplete = useCallback(() => setPhase("reveal"), []);
  const handleRevealComplete = useCallback(() => setPhase("input"), []);

  useMatrixPhaseTimers({
    active: phase === "breath" || phase === "reveal",
    phase: timerPhase,
    attemptKey: attemptIndex,
    onBreathComplete: handleBreathComplete,
    onRevealComplete: handleRevealComplete,
  });

  const handleTileToggle = (index: number) => {
    if (phase !== "input") {
      return;
    }

    const nextSelection = selection.includes(index)
      ? selection.filter((tile) => tile !== index)
      : [...selection, index];

    if (nextSelection.length < activePattern.length) {
      playPuzzleCue(nextSelection.length > selection.length ? "tap" : "deselect");
      setSelection(nextSelection);
      return;
    }

    const matched = isMatrixPatternMatch(activePattern, nextSelection);
    if (matched) {
      playPuzzleCue("solve");
      setFinishedMs(measureElapsedMs());
      setPassed(true);
      setPhase("resolved");
      return;
    }

    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    if (attemptIndex + 1 < stage.maxAttempts) {
      playPuzzleCue("lifeLoss");
      setAttemptIndex(attemptIndex + 1);
      setSelection([]);
      setRetryNotice(true);
      setPhase("breath");
    } else {
      playPuzzleCue("mistake");
      setFinishedMs(measureElapsedMs());
      setPassed(false);
      setPhase("resolved");
    }
  };

  if (phase === "ready") {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          راقب <ArabicCount count={stage.litCount} unit="tile" /> مضيئة على شبكة{" "}
          <bdi className="tabular-nums">
            {stage.gridSize}×{stage.gridSize}
          </bdi>{" "}
          لمدّة ثانيتين، ثم أعد تحديدها (متاح{" "}
          <ArabicCount count={stage.maxAttempts} unit="attempt" />
          ).
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          onClick={() => {
            noteInteraction();
            playPuzzleCue("step");
            setPhase("reveal");
          }}
        >
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          ابدأ العرض
        </Button>
      </div>
    );
  }

  if (phase === "resolved") {
    return (
      <div className="flex flex-col gap-4">
        <Badge
          variant={passed ? "secondary" : "destructive"}
          className="h-7 self-start px-3 text-sm"
        >
          {passed ? (
            <CheckCircle2Icon aria-hidden="true" />
          ) : (
            <XCircleIcon aria-hidden="true" />
          )}
          {passed ? "أحسنت! تذكّرت النمط بدقّة" : "انتهت محاولات هذه المرحلة"}
        </Badge>
        <MatrixGrid
          mode="reveal"
          gridSize={stage.gridSize}
          litIndices={activePattern}
          className="mx-auto w-full max-w-80"
          aria-label="النمط الصحيح"
        />
        <Button
          type="button"
          size="lg"
          className="h-11 w-full sm:mx-auto sm:max-w-sm"
          onClick={() =>
            onStageComplete({
              stageIndex: stage.stageIndex,
              game: "matrix",
              difficulty: stage.difficulty,
              passed,
              mistakes,
              timeMs: finishedMs,
            })
          }
        >
          {continueLabel}
          <ArrowRightIcon
            data-icon="inline-end"
            className="rtl:-scale-x-100"
            aria-hidden="true"
          />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          المحاولة <bdi className="tabular-nums">{attemptIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.maxAttempts}</bdi>
        </span>
        <span aria-live="polite">
          {phase === "breath" ? (
            "استعدّ لمشاهدة النمط الجديد…"
          ) : phase === "reveal" ? (
            "احفظ مواضع البلاطات المضيئة…"
          ) : (
            <>
              اختر <ArabicCount count={stage.litCount} unit="tile" /> (
              <bdi className="tabular-nums">
                {selection.length}/{stage.litCount}
              </bdi>
              )
            </>
          )}
        </span>
      </div>

      {retryNotice && (phase === "breath" || phase === "reveal") && (
        <p role="status" className="text-center text-xs text-destructive">
          {phase === "breath"
            ? "اختيار غير مطابق — يستعد النمط الجديد للعرض…"
            : "اختيار غير مطابق — راقب النمط الجديد."}
        </p>
      )}

      <MatrixPhaseGrid
        phase={timerPhase}
        gridSize={stage.gridSize}
        pattern={activePattern}
        selection={selection}
        onTileToggle={handleTileToggle}
        className="mx-auto w-full max-w-80"
        breathAriaLabel="تهيئة النمط التالي"
      />
    </div>
  );
}
