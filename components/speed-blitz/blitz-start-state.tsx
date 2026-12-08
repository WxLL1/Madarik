"use client";

import { PlayIcon, RefreshCwIcon, TriangleAlertIcon, ZapIcon } from "lucide-react";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { formatArabicOrdinalFeminine } from "@/lib/arabic-format";
import { getGamePostMessage, type GamePostErrorCode } from "@/lib/api/game-post";
import type { BlitzStateResponse } from "@/lib/api/speed-blitz";
import {
  BLITZ_COMBO_BONUS_THRESHOLD,
  BLITZ_MAX_RUNS_PER_DAY,
  BLITZ_POINTS_BY_TIER,
} from "@/lib/progression/speed-blitz";
import {
  getBlitzStateFetchMessage,
  isRetryableBlitzStateFetchErrorCode,
  type BlitzStateFetchErrorCode,
} from "@/lib/speed-blitz/fetch-blitz-state";
import { BlitzSurface } from "./blitz-surface";

interface BlitzStartStateProps {
  readonly signedIn: boolean;
  readonly currentDisplayName?: string | null;
  readonly statsPending: boolean;
  readonly stateErrorCode: BlitzStateFetchErrorCode | null;
  readonly isRetryingState: boolean;
  readonly blitzState: BlitzStateResponse | undefined;
  readonly fallbackPersonalBest: number;
  readonly fallbackPlays: number;
  readonly startPending: boolean;
  readonly startErrorCode: GamePostErrorCode | null;
  readonly onRetryState: () => void;
  readonly onStart: () => void;
}

/**
 * Entry screen for /speed-blitz (PRD §5.16): accent-forward 90s badge,
 * signed-in daily run counter and personal/weekly bests (or GuestSavePrompt),
 * combo-tier scoring guide, numbered MSA rules, and start CTA.
 */
export function BlitzStartState({
  signedIn,
  currentDisplayName,
  statsPending,
  stateErrorCode,
  isRetryingState,
  blitzState,
  fallbackPersonalBest,
  fallbackPlays,
  startPending,
  startErrorCode,
  onRetryState,
  onStart,
}: BlitzStartStateProps) {
  const personalBest = blitzState?.personalBestScore ?? fallbackPersonalBest;
  const plays = blitzState?.plays ?? fallbackPlays;
  const weeklyBest = blitzState?.weeklyBestScore ?? null;
  const remainingRuns = blitzState?.remainingRunsToday ?? BLITZ_MAX_RUNS_PER_DAY;
  const maxRuns = blitzState?.maxRunsPerDay ?? BLITZ_MAX_RUNS_PER_DAY;
  const dailyLimitReached = signedIn && blitzState !== undefined && remainingRuns === 0;

  return (
    <BlitzSurface wide aria-label="التحدّي السريع">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold leading-snug sm:text-3xl">التحدّي السريع</h1>
          <Badge variant="default" className="h-7 px-3 text-sm tabular-nums">
            <ZapIcon aria-hidden="true" />
            <bdi>90</bdi> ثانية
          </Badge>
        </div>
        <p className="leading-relaxed text-muted-foreground">
          تحدٍّ سريع متواصل لمدّة <bdi className="tabular-nums">90</bdi> ثانية: أجب بدقّة
          وسرعة لرفع الكومبو ونقاط كل سؤال.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-5">
          {signedIn ? (
            statsPending ? (
              <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
            ) : stateErrorCode !== null ? (
              <div className="flex flex-col gap-2">
                <Alert variant="destructive">
                  <TriangleAlertIcon aria-hidden="true" />
                  <AlertTitle>{getBlitzStateFetchMessage(stateErrorCode)}</AlertTitle>
                </Alert>
                {isRetryableBlitzStateFetchErrorCode(stateErrorCode) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 min-w-32 self-start"
                    disabled={isRetryingState}
                    onClick={onRetryState}
                  >
                    {isRetryingState ? (
                      <Spinner aria-hidden="true" data-icon="inline-start" />
                    ) : (
                      <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
                    )}
                    أعد المحاولة
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border bg-card px-3 py-2.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      أفضل نتيجة شخصية
                    </p>
                    <p className="text-lg font-bold leading-snug text-foreground">
                      {plays > 0 ? (
                        <>
                          <bdi className="tabular-nums">{personalBest}</bdi> نقطة
                        </>
                      ) : (
                        "لم تُسجَّل بعد"
                      )}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-card px-3 py-2.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      أفضل هذا الأسبوع
                    </p>
                    <p className="text-lg font-bold leading-snug text-foreground">
                      {weeklyBest !== null ? (
                        <>
                          <bdi className="tabular-nums">{weeklyBest}</bdi> نقطة
                        </>
                      ) : (
                        "لم تُسجَّل بعد"
                      )}
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  التشغيلات المتبقية اليوم:{" "}
                  <bdi className="tabular-nums font-semibold text-foreground">
                    {remainingRuns}
                  </bdi>{" "}
                  من <bdi className="tabular-nums">{maxRuns}</bdi>.
                </p>
                {dailyLimitReached && (
                  <Alert>
                    <TriangleAlertIcon aria-hidden="true" />
                    <AlertTitle>
                      وصلتَ إلى حدّ التشغيلات اليومي (
                      <bdi className="tabular-nums">{maxRuns}</bdi> تشغيلة). عد غدًا
                      لجولة جديدة.
                    </AlertTitle>
                  </Alert>
                )}
              </div>
            )
          ) : (
            <GuestSavePrompt
              signInHref="/signin?next=/speed-blitz"
              surface="leaderboard_prompt"
              game="speed_blitz"
            />
          )}

          <div className="flex flex-col gap-3 rounded-xl border border-primary/35 bg-primary/5 p-4">
            <p className="text-sm font-semibold leading-snug text-foreground">
              سلّم الكومبو والنقاط
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border bg-card px-2.5 py-2 text-center">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  المستوى <bdi className="tabular-nums">1</bdi>
                </p>
                <p className="text-base font-bold leading-snug text-foreground">
                  <bdi className="tabular-nums">+{BLITZ_POINTS_BY_TIER[1]}</bdi>
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">البداية</p>
              </div>
              <div className="rounded-lg border border-primary/30 bg-card px-2.5 py-2 text-center">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  المستوى <bdi className="tabular-nums">2</bdi>
                </p>
                <p className="text-base font-bold leading-snug text-primary">
                  <bdi className="tabular-nums">+{BLITZ_POINTS_BY_TIER[2]}</bdi>
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  كومبو <bdi className="tabular-nums">3</bdi> فأكثر
                </p>
              </div>
              <div className="rounded-lg border border-primary/50 bg-card px-2.5 py-2 text-center">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  المستوى <bdi className="tabular-nums">3</bdi>
                </p>
                <p className="text-base font-bold leading-snug text-primary">
                  <bdi className="tabular-nums">+{BLITZ_POINTS_BY_TIER[3]}</bdi>
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  كومبو <bdi className="tabular-nums">6</bdi> فأكثر
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              كل إجابة صحيحة بعد الإجابة{" "}
              {formatArabicOrdinalFeminine(BLITZ_COMBO_BONUS_THRESHOLD)} المتتالية تمنح{" "}
              <bdi dir="ltr" className="tabular-nums">
                +1
              </bdi>{" "}
              نقطة إضافية، وأي خطأ يعيد الكومبو إلى{" "}
              <bdi className="tabular-nums">0</bdi>.
            </p>
          </div>

          <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed">
            <li>
              تدوم الجولة <bdi className="tabular-nums">90</bdi> ثانية متواصلة دون مؤقّت
              لكل سؤال.
            </li>
            <li>
              تتنوع الأسئلة بين الحساب، والمتتاليات، والكلمة المختلفة، وإكمال النمط.
            </li>
            <li>
              اختر الإجابة باللمس أو بمفاتيح الأرقام{" "}
              <bdi className="tabular-nums">1</bdi> إلى{" "}
              <bdi className="tabular-nums">4</bdi> في لوحة المفاتيح.
            </li>
            <li>
              تُحتسب نتيجتك في لوحة صدارة الأسبوع (من الأحد إلى السبت بتوقيت الرياض) مع
              حفظ رقمك الشخصي دائمًا عند تسجيل الدخول.
            </li>
          </ol>

          {startErrorCode !== null && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{getGamePostMessage(startErrorCode)}</AlertTitle>
            </Alert>
          )}

          <Button
            type="button"
            size="lg"
            className="h-11 min-w-40 self-start"
            disabled={startPending || dailyLimitReached}
            onClick={onStart}
          >
            {startPending ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <PlayIcon aria-hidden="true" data-icon="inline-start" />
            )}
            {startPending ? "جارٍ تجهيز الجولة…" : "ابدأ التحدّي"}
          </Button>
        </div>

        <LeaderboardPanel
          game="speed_blitz"
          currentDisplayName={currentDisplayName}
          signedIn={signedIn}
          showGuestPrompt={false}
        />
      </div>
    </BlitzSurface>
  );
}
