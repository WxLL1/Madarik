"use client";

import {
  AwardIcon,
  RotateCcwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  ZapIcon,
} from "lucide-react";
import Link from "next/link";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { MeResponse } from "@/lib/api/me";
import type { BlitzFinishResponse } from "@/lib/api/speed-blitz";
import {
  calculateBlitzAccuracy,
  type BlitzRunSessionState,
} from "@/lib/game/speed-blitz-run";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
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
              <p className="text-xs leading-relaxed text-muted-foreground">أعلى كومبو</p>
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
            <bdi className="tabular-nums font-semibold text-foreground">{accuracy}%</bdi>.
          </p>

          {signedIn ? (
            <div className="flex flex-col gap-3">
              {personalBestScore !== null && personalBestScore > 0 && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  أفضل نتيجة شخصية:{" "}
                  <bdi className="tabular-nums font-semibold text-foreground">
                    {personalBestScore}
                  </bdi>{" "}
                  نقطة.
                </p>
              )}

              {weeklyBestScore !== null && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  أفضل نتيجة لك هذا الأسبوع:{" "}
                  <bdi className="tabular-nums font-semibold text-foreground">
                    {weeklyBestScore}
                  </bdi>{" "}
                  نقطة.
                </p>
              )}

              {isNewPersonalBest && (
                <Badge variant="secondary" className="h-7 px-3 text-sm">
                  <SparklesIcon aria-hidden="true" />
                  رقم شخصي جديد!
                </Badge>
              )}

              {finishPending && (
                <p
                  role="status"
                  className="inline-flex items-center gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <Spinner aria-hidden="true" />
                  جارٍ حفظ نتيجة الجولة…
                </p>
              )}

              {finishFailure !== undefined && (
                <>
                  <Alert variant="destructive">
                    <TriangleAlertIcon aria-hidden="true" />
                    <AlertTitle>
                      {getGamePostMessage(finishFailure.code)}
                      {finishFailure.code === "UNAUTHORIZED" && (
                        <>
                          {" "}
                          <Link href="/signin?next=/speed-blitz" className="underline">
                            تسجيل الدخول
                          </Link>
                        </>
                      )}
                    </AlertTitle>
                  </Alert>
                  {onRetryFinish !== undefined &&
                    isRetryableGamePostErrorCode(finishFailure.code) && (
                      <Button
                        type="button"
                        size="lg"
                        className="h-11 min-w-32 self-start"
                        disabled={finishPending}
                        onClick={onRetryFinish}
                      >
                        أعد الحفظ
                      </Button>
                    )}
                </>
              )}

              {progression !== null && (
                <>
                  {progression.xp_awarded > 0 ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      نقاط الخبرة المكتسبة:{" "}
                      <bdi className="tabular-nums font-semibold text-foreground">
                        +{progression.xp_awarded}
                      </bdi>{" "}
                      نقطة.
                    </p>
                  ) : progression.base_xp > 0 ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
                      <bdi className="tabular-nums">1,000</bdi> نقطة).
                    </p>
                  ) : null}

                  <StreakSummary
                    current={progression.streak.current}
                    best={progression.streak.best}
                  />

                  {progression.challenge_credited && (
                    <Badge variant="secondary" className="h-7 px-3 text-sm">
                      <SparklesIcon aria-hidden="true" />
                      أكملتَ التحدّي اليومي (+<bdi className="tabular-nums">50</bdi> نقطة)
                    </Badge>
                  )}

                  {progression.new_milestones.map((days) => (
                    <Badge key={days} variant="secondary" className="h-7 px-3 text-sm">
                      <SparklesIcon aria-hidden="true" />
                      إنجاز سلسلة <bdi className="tabular-nums">{days}</bdi> أيام
                    </Badge>
                  ))}

                  {progression.new_achievements.map((key) => (
                    <Badge key={key} variant="secondary" className="h-7 px-3 text-sm">
                      <AwardIcon aria-hidden="true" />
                      إنجاز مفتوح: {resolveAchievementTitle(key, achievementCatalog)}
                    </Badge>
                  ))}
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <GuestSavePrompt />
              <div>
                <Button asChild variant="outline" size="lg" className="h-11">
                  <Link href="/signin?next=/speed-blitz">تسجيل الدخول</Link>
                </Button>
              </div>
            </div>
          )}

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
