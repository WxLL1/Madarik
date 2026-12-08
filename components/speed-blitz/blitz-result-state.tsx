"use client";

import { RotateCcwIcon, SparklesIcon, ZapIcon } from "lucide-react";
import Link from "next/link";

import { GameProgressionSummary } from "@/components/game-progression-summary";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { type GamePostErrorCode } from "@/lib/api/game-post";
import type { MeResponse } from "@/lib/api/me";
import type { BlitzFinishResponse } from "@/lib/api/speed-blitz";
import {
  calculateBlitzAccuracy,
  type BlitzRunSessionState,
} from "@/lib/game/speed-blitz-run";
import { BlitzSurface } from "./blitz-surface";

interface BlitzResultStateProps {
  readonly run: BlitzRunSessionState;
  readonly signedIn: boolean;
  readonly personalBestScore: number | null;
  readonly isNewPersonalBest: boolean;
  readonly weeklyBestScore: number | null;
  readonly remainingRunsToday: number;
  readonly currentDisplayName: string | null;
  readonly finishPending: boolean;
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly finishResult: BlitzFinishResponse | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly startPending: boolean;
  readonly onRetryFinish?: () => void;
  readonly onReplay: () => void;
  readonly onBackToStart: () => void;
}

/**
 * Post-run Speed Blitz summary (PRD §5.16): final score, combo & accuracy
 * metrics, personal high score, XP/streak/challenge/achievements (or
 * GuestSavePrompt), and the live DB-backed Weekly Leaderboard.
 */
export function BlitzResultState({
  run,
  signedIn,
  personalBestScore,
  isNewPersonalBest,
  weeklyBestScore,
  remainingRunsToday,
  currentDisplayName,
  finishPending,
  finishFailure,
  finishResult,
  achievementCatalog,
  startPending,
  onRetryFinish,
  onReplay,
  onBackToStart,
}: BlitzResultStateProps) {
  const displayScore = finishResult?.run.score ?? run.score;
  const displayMaxCombo = finishResult?.run.maxCombo ?? run.maxCombo;
  const displayCorrect = finishResult?.run.correct ?? run.correct;
  const displayWrong = finishResult?.run.wrong ?? run.wrong;
  const accuracy = calculateBlitzAccuracy(displayCorrect, displayWrong);
  const progression = finishResult?.progression ?? null;

  return (
    <BlitzSurface wide aria-label="نتيجة التحدّي السريع">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">
          {run.endedEarly ? "انتهت الجولة" : "انتهى الوقت!"}
        </h1>
        <Badge variant="default" className="h-7 px-3 text-sm tabular-nums">
          <ZapIcon aria-hidden="true" />
          <bdi>{displayScore}</bdi> نقطة
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted-foreground">النقاط</p>
              <p className="text-xl font-bold leading-snug text-foreground">
                <bdi className="tabular-nums">{displayScore}</bdi>
              </p>
            </div>
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                أعلى كومبو
              </p>
              <p className="text-xl font-bold leading-snug text-foreground">
                <bdi className="tabular-nums">{displayMaxCombo}</bdi>
              </p>
            </div>
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                إجابات صحيحة
              </p>
              <p className="text-xl font-bold leading-snug text-foreground">
                <bdi className="tabular-nums">{displayCorrect}</bdi>
              </p>
            </div>
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                إجابات خاطئة
              </p>
              <p className="text-xl font-bold leading-snug text-foreground">
                <bdi className="tabular-nums">{displayWrong}</bdi>
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            نسبة الدقة:{" "}
            <bdi className="tabular-nums font-semibold text-foreground">
              {accuracy}%
            </bdi>
            .
          </p>

          {signedIn && personalBestScore !== null && personalBestScore > 0 && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              أفضل نتيجة شخصية:{" "}
              <bdi className="tabular-nums font-semibold text-foreground">
                {personalBestScore}
              </bdi>{" "}
              نقطة.
            </p>
          )}

          {signedIn && weeklyBestScore !== null && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              أفضل نتيجة لك هذا الأسبوع:{" "}
              <bdi className="tabular-nums font-semibold text-foreground">
                {weeklyBestScore}
              </bdi>{" "}
              نقطة.
            </p>
          )}

          {signedIn && isNewPersonalBest && (
            <Badge variant="secondary" className="h-7 px-3 text-sm">
              <SparklesIcon aria-hidden="true" />
              رقم شخصي جديد!
            </Badge>
          )}

          <GameProgressionSummary
            signedIn={signedIn}
            summary={progression}
            finishPending={finishPending}
            pendingMessage="جارٍ حفظ نتيجة الجولة…"
            finishFailure={finishFailure ?? null}
            onRetryFinish={onRetryFinish}
            signInHref="/signin?next=/speed-blitz"
            showGuestSignInCta
            achievementCatalog={achievementCatalog}
          />

          <div className="flex flex-wrap justify-start gap-2">
            <Button
              type="button"
              size="lg"
              className="h-11 min-w-32"
              disabled={startPending || (signedIn && remainingRunsToday === 0)}
              onClick={onReplay}
            >
              {startPending ? (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              ) : (
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
              )}
              جولة جديدة
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 min-w-32"
              onClick={onBackToStart}
            >
              شاشة البداية
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
              <Link href="/">الصفحة الرئيسية</Link>
            </Button>
          </div>
        </div>

        <LeaderboardPanel
          game="speed_blitz"
          currentDisplayName={currentDisplayName}
          signedIn={signedIn}
          deferred={finishPending}
          showSignInCta={false}
        />
      </div>
    </BlitzSurface>
  );
}
