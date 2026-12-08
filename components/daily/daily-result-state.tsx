"use client";

import { useEffect, useState } from "react";
import {
  AwardIcon,
  CheckCircle2Icon,
  MedalIcon,
  MinusCircleIcon,
  TrophyIcon,
} from "lucide-react";
import Link from "next/link";

import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { GuestProofSubmission } from "@/lib/api/guest-claim-schemas";
import type { MeResponse } from "@/lib/api/me";
import { formatCountdown, formatLocalizedRiyadhMidnight } from "@/lib/daily/countdown";
import type { DailyRecord } from "@/lib/daily/daily-record";
import { publicEnv } from "@/lib/env";
import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_GAME_LABELS,
  resolveDailyMedal,
  type DailyBundlePayload,
  type DailyMedalTier,
} from "@/lib/game/daily-bundle";
import { getNextRiyadhMidnight, type CivilDate } from "@/lib/game/riyadh-date";
import { buildDailyShareText, formatElapsedTime } from "@/lib/game/share";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { useMe } from "@/lib/hooks/use-me";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { DailyDifficultyBadge } from "./daily-difficulty-badge";
import { DailySurface } from "./daily-surface";

interface DailyResultStateProps {
  readonly puzzleDate: CivilDate;
  readonly record: DailyRecord;
  readonly payload: DailyBundlePayload | null;
  readonly signedIn: boolean;
  readonly finishSummary?: GameResultSummary | null;
  readonly guestClaimSubmission?: GuestProofSubmission | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly onRetryFinish?: () => void;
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

function medalBadgeStyle(tier: DailyMedalTier): {
  readonly variant: "default" | "secondary" | "outline";
  readonly className: string;
} {
  switch (tier) {
    case "flawless":
      return {
        variant: "default",
        className: "h-7 self-start px-3 text-sm",
      };
    case "gold":
      return {
        variant: "outline",
        className:
          "h-7 self-start border-d1/50 bg-d1-soft px-3 text-sm text-foreground",
      };
    case "silver":
      return {
        variant: "secondary",
        className: "h-7 self-start px-3 text-sm",
      };
    case "bronze":
      return {
        variant: "outline",
        className: "h-7 self-start border-border bg-muted px-3 text-sm text-foreground",
      };
    case "none":
      return {
        variant: "outline",
        className: "h-7 self-start px-3 text-sm text-muted-foreground",
      };
  }
}

function MedalBadgeIcon({ tier }: { readonly tier: DailyMedalTier }) {
  switch (tier) {
    case "flawless":
    case "gold":
      return <TrophyIcon aria-hidden="true" />;
    case "silver":
      return <AwardIcon aria-hidden="true" />;
    case "bronze":
      return <MedalIcon aria-hidden="true" />;
    case "none":
      return <CheckCircle2Icon aria-hidden="true" />;
  }
}

/**
 * Isolated client-mounted 1 Hz Riyadh midnight countdown leaf so updating
 * every second never re-renders the finished daily result card or share UI.
 */
function DailyMidnightCountdown({
  userTimezone,
}: {
  readonly userTimezone: string | null;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const syncClock = () => setNowMs(Date.now());
    const initialFrame = window.requestAnimationFrame(syncClock);
    const interval = window.setInterval(syncClock, 1000);
    return () => {
      window.cancelAnimationFrame(initialFrame);
      window.clearInterval(interval);
    };
  }, []);

  const nextPuzzleInMs =
    nowMs === null
      ? null
      : Math.max(0, getNextRiyadhMidnight(new Date(nowMs)).getTime() - nowMs);
  const localizedMidnight =
    nowMs !== null && userTimezone !== null
      ? formatLocalizedRiyadhMidnight(new Date(nowMs), userTimezone)
      : null;

  return (
    <p className="text-sm leading-relaxed text-muted-foreground">
      {nextPuzzleInMs !== null ? (
        <>
          لغز جديد بعد{" "}
          <bdi className="tabular-nums font-semibold text-foreground">
            {formatCountdown(nextPuzzleInMs)}
          </bdi>{" "}
          عند منتصف الليل بتوقيت الرياض
          {localizedMidnight !== null ? (
            <>
              {" "}
              (<bdi className="tabular-nums">{localizedMidnight}</bdi> بتوقيتك)
            </>
          ) : null}
          .
        </>
      ) : (
        "يتجدّد اللغز يوميًا عند منتصف الليل بتوقيت الرياض."
      )}
    </p>
  );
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
  guestClaimSubmission = null,
  achievementCatalog,
  finishFailure,
  onRetryFinish,
}: DailyResultStateProps) {
  const me = useMe();
  const stagesPassed = record.completedStages.filter((stage) => stage.passed).length;
  const won = record.status === "won";
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: !signedIn && guestClaimSubmission !== null,
    game: "daily_puzzle",
    claimKey: `daily:${puzzleDate}:${record.timeMs}:${stagesPassed}`,
    signInHref: "/signin?next=/daily",
    buildSubmission: () => guestClaimSubmission,
  });
  const potential = !signedIn
    ? computeGuestPotentialReward({ game: "daily_puzzle", stagesPassed }, puzzleDate)
    : null;

  const medal = resolveDailyMedal(stagesPassed, record.totalMistakes);
  const badgeStyle = medalBadgeStyle(medal.tier);
  const userTimezone = signedIn ? (me.data?.profile.timezone ?? null) : null;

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
          <Badge variant={badgeStyle.variant} className={badgeStyle.className}>
            <MedalBadgeIcon tier={medal.tier} />
            <span>{medal.label}</span>
            <span className="text-xs opacity-80">
              (<bdi className="tabular-nums">{stagesPassed}</bdi>/
              <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi>)
            </span>
          </Badge>

          <p className="text-sm leading-relaxed text-muted-foreground">
            الوقت الإجمالي:{" "}
            <bdi className="tabular-nums font-semibold text-foreground">
              {formatElapsedTime(record.timeMs)}
            </bdi>
            ، وإجمالي الأخطاء:{" "}
            <bdi className="tabular-nums">{record.totalMistakes}</bdi>.
          </p>

          <GameProgressionSummary
            signedIn={signedIn}
            summary={finishSummary}
            fallbackStreak={me.data?.streak ?? null}
            streakLastDay={
              finishSummary !== null ? puzzleDate : (me.data?.streak.lastDay ?? null)
            }
            freezesAvailable={
              finishSummary?.freezes_available ?? me.data?.streak.freezesAvailable ?? 0
            }
            userTimezone={userTimezone}
            streakLoading={me.isPending}
            finishFailure={finishFailure ?? null}
            onRetryFinish={onRetryFinish}
            signInHref="/signin?next=/daily"
            showGuestSignInCta
            guestConversion={
              potential !== null
                ? {
                    potentialXp: potential.totalPotentialXp,
                    challengeBonusXp: potential.dailyChallengeBonusXp,
                    embedded: true,
                    game: "daily_puzzle",
                    action: canClaim ? "claim_and_signin" : "signin",
                    extraNote: canClaim
                      ? "تُحفظ نتيجة هذه الجولة تلقائيًا عند تسجيل الدخول خلال 15 دقيقة."
                      : undefined,
                    onSignInClick: canClaim ? handleSignInClick : undefined,
                  }
                : undefined
            }
            achievementCatalog={achievementCatalog}
          />

          <div className="flex flex-wrap justify-start gap-2 pt-1">
            {payload !== null && (
              <ShareResultButton
                game="daily_puzzle"
                puzzleDate={puzzleDate}
                label="شارك النتيجة"
                buildText={() =>
                  buildDailyShareText({
                    puzzleNumber: payload.number,
                    stages: record.completedStages,
                    timeMs: record.timeMs,
                    siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
                  })
                }
              />
            )}
            <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
              <Link href="/">الصفحة الرئيسية</Link>
            </Button>
          </div>

          <DailyMidnightCountdown userTimezone={userTimezone} />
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
                        className="size-4 text-primary"
                        aria-label="أُنجِزت"
                      />
                    ) : (
                      <MinusCircleIcon
                        className="size-4 text-muted-foreground"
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
