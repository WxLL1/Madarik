"use client";

import { useEffect, useState } from "react";
import {
  AwardIcon,
  CircleCheckIcon,
  CircleXIcon,
  RefreshCwIcon,
  Share2Icon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { DailyGroupBand } from "@/components/daily/daily-group-band";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { StreakSummary } from "@/components/streak-summary";
import { trackShareClicked } from "@/lib/analytics/track-analytics-event";
import { publicEnv } from "@/lib/env";
import { formatCountdown } from "@/lib/daily/countdown";
import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { getNextRiyadhMidnight, type CivilDate } from "@/lib/game/riyadh-date";
import {
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { useMe } from "@/lib/hooks/use-me";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
import { buildDailyShareText, formatElapsedTime } from "@/lib/game/share";
import type { DailyPayload } from "@/lib/game/schemas";
import type { DailyRecord } from "@/lib/daily/daily-record";
import { DailySurface } from "./daily-surface";

interface DailyResultStateProps {
  readonly puzzleDate: CivilDate;
  readonly record: DailyRecord;
  readonly payload: DailyPayload | null;
  /** The session decides where the streak is read from: the server for a
   *  signed-in user, the pinned sign-in prompt for a guest (PRD §5.6). */
  readonly signedIn: boolean;
  readonly finishSummary?: GameResultSummary | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  /** The failed finish post, when the day's result could not be recorded. */
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly onRetryFinish?: () => void;
}

function isShareAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * The finished day's result: outcome, full solution reveal, time, mistakes,
 * streak, share, and the countdown to the next puzzle. Everything derivable
 * from the record renders even when the puzzle payload cannot be fetched; the
 * reveal and the share need the payload, so they wait for it.
 *
 * The countdown target is read once on the client (the component never mounts
 * during prerender, so the clock read cannot bake a stale value into static
 * HTML) and then ticks every second.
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

  // One burst celebrates a won day — never a loss, never under reduced motion
  // (the result screen itself carries the outcome). Loaded on demand so the
  // celebration stays out of the first /daily chunk.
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

    // One event per share intent, before any share path can bail out —
    // a cancelled sheet is still an intent (PRD §5.5).
    trackShareClicked(puzzleDate);

    const text = buildDailyShareText({
      puzzleNumber: payload.number,
      guesses: record.guesses,
      mistakes: record.mistakes,
      timeMs: record.timeMs,
      siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
    });

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        // The user closed the share sheet; nothing else should happen.
        if (isShareAbort(error)) {
          return;
        }
        // Anything else falls through to the clipboard fallback.
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      toast.success("نُسِخت نتيجتك.");
    } catch {
      toast.error("تعذّر نسخ النتيجة. حاول مرة أخرى.");
    }
  };

  return (
    <DailySurface aria-label="لغز اليوم">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        {payload !== null && (
          <Badge variant="secondary" className="tabular-nums">
            رقم <bdi>{payload.number}</bdi>
          </Badge>
        )}
      </div>
      <Badge variant={won ? "secondary" : "destructive"} className="h-7 px-3 text-sm">
        {won ? (
          <CircleCheckIcon aria-hidden="true" />
        ) : (
          <CircleXIcon aria-hidden="true" />
        )}
        {won ? "أنهيت اللغز بنجاح" : "لم يكتمل اللغز"}
      </Badge>
      <p className="text-sm leading-relaxed text-muted-foreground">
        الوقت: <bdi className="tabular-nums">{formatElapsedTime(record.timeMs)}</bdi>،
        والأخطاء: <bdi className="tabular-nums">{record.mistakes}</bdi> من{" "}
        <bdi className="tabular-nums">{MAX_DAILY_MISTAKES}</bdi>.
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
                <RefreshCwIcon data-icon="inline-start" />
                أعد الحفظ
              </Button>
            )}
        </>
      )}
      {payload !== null && (
        <div className="flex flex-col gap-2" aria-label="الحل الكامل">
          {payload.payload.groups.map((group) => (
            <DailyGroupBand key={group.difficulty} group={group} />
          ))}
        </div>
      )}
      <div className="flex justify-center gap-2">
        <Button
          type="button"
          size="lg"
          className="h-11 min-w-32"
          onClick={() => void handleShare()}
          disabled={payload === null}
        >
          <Share2Icon data-icon="inline-start" />
          شارك النتيجة
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
      <p className="text-center text-sm leading-relaxed text-muted-foreground">
        لغز جديد بعد{" "}
        <bdi className="tabular-nums">{formatCountdown(nextPuzzleInMs)}</bdi> عند منتصف
        الليل بتوقيت الرياض.
      </p>
    </DailySurface>
  );
}

/**
 * The four difficulty ramp tokens, converted to sRGB through the rendering
 * engine itself: canvas-confetti's color parser understands hex/rgb/hsl but
 * not oklch, so each token is painted onto a 1×1 canvas and read back as the
 * resolved rgb() value. Token-driven (no literals) and dark-mode aware.
 */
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
