"use client";

import {
  AwardIcon,
  CheckIcon,
  HeartCrackIcon,
  RotateCcwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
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
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import type {
  ReverseRecallRoundFeedback,
  ReverseRecallSessionSummary,
} from "@/lib/game/reverse-recall";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
import { ReverseRecallSurface } from "./reverse-recall-surface";

interface ReverseRecallResultStateProps {
  readonly summary: ReverseRecallSessionSummary;
  readonly lastRound: ReverseRecallRoundFeedback | null;
  readonly personalBestLength: number | null;
  readonly isNewBest: boolean;
  readonly signedIn: boolean;
  readonly finishPending: boolean;
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly resultSummary: GameResultSummary | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onRetryFinish?: () => void;
  readonly onReplay: () => void;
  readonly onBackToStart: () => void;
}

/**
 * End-of-session summary for /reverse-recall (PRD §5.15): displays the reached
 * length, completed levels, final-round comparison, server-recorded XP/streak/
 * daily-challenge/achievements for signed-in players, or the pinned sign-in
 * prompt for guests.
 */
export function ReverseRecallResultState({
  summary,
  lastRound,
  personalBestLength,
  isNewBest,
  signedIn,
  finishPending,
  finishFailure,
  resultSummary,
  achievementCatalog,
  onRetryFinish,
  onReplay,
  onBackToStart,
}: ReverseRecallResultStateProps) {
  const expectedReverse = lastRound !== null ? [...lastRound.sequence].reverse() : null;

  return (
    <ReverseRecallSurface
      wide={lastRound !== null && expectedReverse !== null}
      aria-label="نتيجة الاستدعاء العكسي"
    >
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">انتهت الجلسة</h1>
        <Badge variant="destructive" className="h-7 px-3 text-sm">
          <HeartCrackIcon aria-hidden="true" />
          نفدت الأرواح
        </Badge>
      </div>

      <div
        className={cn(
          "grid grid-cols-1 gap-6",
          lastRound !== null &&
            expectedReverse !== null &&
            "lg:grid-cols-2 lg:items-start lg:gap-8",
        )}
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                أعلى طول وصلتَ إليه
              </p>
              <p className="text-xl font-bold leading-snug text-foreground">
                <bdi className="tabular-nums">{summary.bestLength}</bdi> أرقام
              </p>
            </div>
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                المستويات المكتملة
              </p>
              <p className="text-xl font-bold leading-snug text-foreground">
                <bdi className="tabular-nums">{summary.levelsCompleted}</bdi>
              </p>
            </div>
          </div>

          {signedIn ? (
            <div className="flex flex-col gap-3">
              {personalBestLength !== null && personalBestLength > 0 && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  أفضل طول سُجّل لك:{" "}
                  <bdi className="tabular-nums font-semibold text-foreground">
                    {personalBestLength}
                  </bdi>{" "}
                  أرقام.
                </p>
              )}

              {isNewBest && (
                <Badge variant="secondary" className="h-7 px-3 text-sm">
                  <SparklesIcon aria-hidden="true" />
                  أفضل طول جديد
                </Badge>
              )}

              {finishPending && (
                <p
                  role="status"
                  className="inline-flex items-center gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <Spinner aria-hidden="true" />
                  جارٍ حفظ نتيجة الجلسة…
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
                          <Link href="/signin?next=/reverse-recall" className="underline">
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

              {resultSummary !== null && (
                <>
                  {resultSummary.xp_awarded > 0 ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      نقاط الخبرة المكتسبة:{" "}
                      <bdi className="tabular-nums font-semibold text-foreground">
                        +{resultSummary.xp_awarded}
                      </bdi>{" "}
                      نقطة.
                    </p>
                  ) : resultSummary.base_xp > 0 ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
                      <bdi className="tabular-nums">1,000</bdi> نقطة).
                    </p>
                  ) : null}

                  <StreakSummary
                    current={resultSummary.streak.current}
                    best={resultSummary.streak.best}
                  />

                  {resultSummary.challenge_credited && (
                    <Badge variant="secondary" className="h-7 px-3 text-sm">
                      <SparklesIcon aria-hidden="true" />
                      أكملتَ التحدّي اليومي (+<bdi className="tabular-nums">50</bdi> نقطة)
                    </Badge>
                  )}

                  {resultSummary.new_milestones.map((days) => (
                    <Badge key={days} variant="secondary" className="h-7 px-3 text-sm">
                      <SparklesIcon aria-hidden="true" />
                      إنجاز سلسلة <bdi className="tabular-nums">{days}</bdi> أيام
                    </Badge>
                  ))}

                  {resultSummary.new_achievements.map((key) => (
                    <Badge key={key} variant="secondary" className="h-7 px-3 text-sm">
                      <AwardIcon aria-hidden="true" />
                      إنجاز مفتوح: {resolveAchievementTitle(key, achievementCatalog)}
                    </Badge>
                  ))}
                </>
              )}
            </div>
          ) : (
            <GuestSavePrompt />
          )}

          <div className="flex flex-wrap justify-start gap-2 pt-1">
            <Button type="button" size="lg" className="h-11 min-w-32" onClick={onReplay}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              جلسة جديدة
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

        {lastRound !== null && expectedReverse !== null && (
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <p className="text-xs font-medium leading-relaxed text-muted-foreground">
              مراجعة الجولة الأخيرة
            </p>

            <div className="flex flex-col gap-1.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                التسلسل المعروض
              </p>
              <div dir="ltr" className="flex w-fit max-w-full flex-wrap gap-1.5">
                {lastRound.sequence.map((digit, index) => (
                  <span
                    key={`recap-seq-${index}`}
                    className="inline-flex h-9 min-w-9 items-center justify-center rounded-md border border-border bg-background px-2 text-sm font-semibold text-foreground"
                  >
                    <bdi className="tabular-nums">{digit}</bdi>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                الإدخال العكسي الصحيح
              </p>
              <div dir="ltr" className="flex w-fit max-w-full flex-wrap gap-1.5">
                {expectedReverse.map((digit, index) => (
                  <span
                    key={`recap-exp-${index}`}
                    className="inline-flex h-9 min-w-9 items-center justify-center rounded-md border border-primary/40 bg-primary/10 px-2 text-sm font-semibold text-foreground"
                  >
                    <bdi className="tabular-nums">{digit}</bdi>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="text-xs leading-relaxed text-muted-foreground">إدخالك</p>
              <div dir="ltr" className="flex w-fit max-w-full flex-wrap gap-1.5">
                {lastRound.input.map((digit, index) => {
                  const isMatch = digit === expectedReverse[index];
                  return (
                    <span
                      key={`recap-inp-${index}`}
                      className={cn(
                        "inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-md border px-2 text-sm font-semibold",
                        isMatch
                          ? "border-primary/40 bg-primary/10 text-foreground"
                          : "border-destructive/40 bg-destructive/10 text-destructive",
                      )}
                    >
                      <bdi className="tabular-nums">{digit}</bdi>
                      {isMatch ? (
                        <CheckIcon className="size-3" aria-hidden="true" />
                      ) : (
                        <XIcon className="size-3" aria-hidden="true" />
                      )}
                      <span className="sr-only">
                        {isMatch ? "رقم مطابق" : "رقم غير مطابق"}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </ReverseRecallSurface>
  );
}
