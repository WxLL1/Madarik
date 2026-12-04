"use client";

import { useEffect, useState } from "react";
import {
  AwardIcon,
  CheckCircle2Icon,
  CircleCheckIcon,
  CircleXIcon,
  RefreshCwIcon,
  Share2Icon,
  SparklesIcon,
  TriangleAlertIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { trackShareClicked } from "@/lib/analytics/track-analytics-event";
import {
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { formatCountdown } from "@/lib/daily/countdown";
import type { DailyRecord } from "@/lib/daily/daily-record";
import { publicEnv } from "@/lib/env";
import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_GAME_LABELS,
  type DailyBundlePayload,
} from "@/lib/game/daily-bundle";
import { getNextRiyadhMidnight, type CivilDate } from "@/lib/game/riyadh-date";
import { buildDailyShareText, formatElapsedTime } from "@/lib/game/share";
import { useMe } from "@/lib/hooks/use-me";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
import { DailyDifficultyBadge } from "./daily-difficulty-badge";
import { DailySurface } from "./daily-surface";

interface DailyResultStateProps {
  readonly puzzleDate: CivilDate;
  readonly record: DailyRecord;
  readonly payload: DailyBundlePayload | null;
  readonly signedIn: boolean;
  readonly finishSummary?: GameResultSummary | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly onRetryFinish?: () => void;
}

function isShareAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

const RAMP_VARIABLES = ["--d1", "--d2", "--d3", "--d4"] as const;

function readRampColors(): string[] {
  const styles = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  if (context === null) {
    return [];
  }

  return RAMP_VARIABLES.flatMap((name) => {
    const value = styles.getPropertyValue(name).trim();
    if (value.length === 0) {
      return [];
    }

    context.clearRect(0, 0, 1, 1);
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return alpha === 0 ? [] : [`rgb(${red} ${green} ${blue})`];
  });
}

/**
 * Finished day result screen showing total stages passed (X/6), per-stage
 * breakdown with difficulty badges, XP/streak/achievements, share text, and
 * the Riyadh midnight countdown.
 */
export function DailyResultState({
  puzzleDate,
  record,
  payload,
  signedIn,
  finishSummary = null,
  achievementCatalog,
  finishFailure,
  onRetryFinish,
}: DailyResultStateProps) {
  const me = useMe();
  const stagesPassed = record.completedStages.filter((stage) => stage.passed).length;
  const won = record.status === "won";

  const [nextPuzzleInMs, setNextPuzzleInMs] = useState(() => {
    const now = new Date();
    return getNextRiyadhMidnight(now).getTime() - now.getTime();
  });

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      setNextPuzzleInMs(getNextRiyadhMidnight(now).getTime() - now.getTime());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!won) {
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let cancelled = false;
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (cancelled) {
        return;
      }
      confetti({
        particleCount: 120,
        spread: 75,
        origin: { y: 0.6 },
        colors: readRampColors(),
      });
    });

    return () => {
      cancelled = true;
    };
  }, [won]);

  const handleShare = async () => {
    if (payload === null) {
      return;
    }

    trackShareClicked(puzzleDate);

    const text = buildDailyShareText({
      puzzleNumber: payload.number,
      stages: record.completedStages,
      timeMs: record.timeMs,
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
      const { toast } = await import("sonner");
      toast.success("نُسِخت نتيجتك.");
    } catch {
      const { toast } = await import("sonner");
      toast.error("تعذّر نسخ النتيجة. حاول مرة أخرى.");
    }
  };

  return (
    <DailySurface wide aria-label="نتيجة لغز اليوم">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        {payload !== null && (
          <Badge variant="secondary" className="tabular-nums">
            رقم <bdi>{payload.number}</bdi>
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <Badge
            variant={won ? "secondary" : "destructive"}
            className="h-7 self-start px-3 text-sm"
          >
            {won ? (
              <CircleCheckIcon aria-hidden="true" />
            ) : (
              <CircleXIcon aria-hidden="true" />
            )}
            {won ? (
              <>
                أتممت جميع المراحل (<bdi className="tabular-nums">6/6</bdi>)
              </>
            ) : (
              <>
                أنهيت جولة اليوم (اجتزت{" "}
                <bdi className="tabular-nums">{stagesPassed}</bdi> من{" "}
                <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi>)
              </>
            )}
          </Badge>

          <p className="text-sm leading-relaxed text-muted-foreground">
            الوقت الإجمالي:{" "}
            <bdi className="tabular-nums font-semibold text-foreground">
              {formatElapsedTime(record.timeMs)}
            </bdi>
            ، وإجمالي الأخطاء:{" "}
            <bdi className="tabular-nums">{record.totalMistakes}</bdi>.
          </p>

          {signedIn ? (
            <div className="flex flex-col gap-3">
              {finishSummary !== null && (
                <>
                  {finishSummary.xp_awarded > 0 ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      نقاط الخبرة المكتسبة:{" "}
                      <bdi className="tabular-nums font-semibold text-foreground">
                        +{finishSummary.xp_awarded}
                      </bdi>{" "}
                      نقطة.
                    </p>
                  ) : finishSummary.base_xp > 0 ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
                      <bdi className="tabular-nums">1,000</bdi> نقطة).
                    </p>
                  ) : null}
                </>
              )}

              {me.data !== undefined ? (
                <StreakSummary
                  current={me.data.streak.current}
                  best={me.data.streak.best}
                />
              ) : finishSummary !== null ? (
                <StreakSummary
                  current={finishSummary.streak.current}
                  best={finishSummary.streak.best}
                />
              ) : (
                <Skeleton className="h-5 w-52" />
              )}

              {finishSummary !== null && (
                <>
                  {finishSummary.challenge_credited && (
                    <Badge variant="secondary" className="h-7 px-3 text-sm">
                      <SparklesIcon aria-hidden="true" />
                      أكملتَ التحدّي اليومي (+<bdi className="tabular-nums">50</bdi> نقطة)
                    </Badge>
                  )}

                  {finishSummary.new_milestones.map((days) => (
                    <Badge key={days} variant="secondary" className="h-7 px-3 text-sm">
                      <SparklesIcon aria-hidden="true" />
                      إنجاز سلسلة <bdi className="tabular-nums">{days}</bdi> أيام
                    </Badge>
                  ))}

                  {finishSummary.new_achievements.map((key) => (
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
                  <Link href="/signin?next=/daily">تسجيل الدخول</Link>
                </Button>
              </div>
            </div>
          )}

          {finishFailure !== undefined && (
            <>
              <Alert variant="destructive">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertTitle>{getGamePostMessage(finishFailure.code)}</AlertTitle>
              </Alert>
              {onRetryFinish !== undefined &&
                isRetryableGamePostErrorCode(finishFailure.code) && (
                  <Button
                    size="lg"
                    className="h-11 min-w-32 self-start"
                    onClick={onRetryFinish}
                  >
                    <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                    أعد الحفظ
                  </Button>
                )}
            </>
          )}

          <div className="flex flex-wrap justify-start gap-2 pt-1">
            <Button
              type="button"
              size="lg"
              className="h-11 min-w-32"
              onClick={() => void handleShare()}
              disabled={payload === null}
            >
              <Share2Icon data-icon="inline-start" aria-hidden="true" />
              شارك النتيجة
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
              <Link href="/">الصفحة الرئيسية</Link>
            </Button>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            لغز جديد بعد{" "}
            <bdi className="tabular-nums">{formatCountdown(nextPuzzleInMs)}</bdi> عند
            منتصف الليل بتوقيت الرياض.
          </p>
        </div>

        <div className="flex flex-col gap-3" aria-label="ملخّص المراحل الست">
          <h2 className="text-base font-semibold text-foreground">ملخّص المراحل</h2>
          <ul className="flex flex-col gap-2">
            {record.completedStages.map((stage) => {
              const label = DAILY_STAGE_GAME_LABELS[stage.game];
              return (
                <li
                  key={stage.stageIndex}
                  className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      <bdi className="tabular-nums">{stage.stageIndex + 1}</bdi>.{" "}
                      {stage.game === "n_back" ? <bdi>{label}</bdi> : label}
                    </span>
                    <DailyDifficultyBadge difficulty={stage.difficulty} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <bdi className="tabular-nums">
                      {formatElapsedTime(stage.timeMs)}
                    </bdi>
                    {stage.passed ? (
                      <CheckCircle2Icon
                        className="size-4 text-emerald-700 dark:text-emerald-400"
                        aria-label="أُنجِزت"
                      />
                    ) : (
                      <XCircleIcon
                        className="size-4 text-destructive"
                        aria-label="لم تكتمل"
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </DailySurface>
  );
}
