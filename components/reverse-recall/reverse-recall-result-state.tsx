"use client";

import {
  CheckIcon,
  HeartCrackIcon,
  RotateCcwIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

import { ArabicCount } from "@/components/arabic-count";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import type {
  ReverseRecallRoundFeedback,
  ReverseRecallSessionSummary,
} from "@/lib/game/reverse-recall";
import { buildReverseRecallShareText } from "@/lib/game/share";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { ReverseRecallSurface } from "./reverse-recall-surface";

interface ReverseRecallResultStateProps {
  readonly summary: ReverseRecallSessionSummary;
  readonly runKey?: string;
  readonly guestStartToken?: string | null;
  readonly finishPayload?: {
    readonly levels_completed: number;
    readonly best_length: number;
  } | null;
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
 * daily-challenge/achievements for signed-in players, or contextual guest
 * conversion + auto-claim across OAuth.
 */
export function ReverseRecallResultState({
  summary,
  runKey = `reverse:${summary.bestLength}:${summary.levelsCompleted}`,
  guestStartToken = null,
  finishPayload = null,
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
  const riyadhToday = useRiyadhToday();
  const headingRef = useFocusOnTransition(true, runKey);
  useCelebrationConfetti(signedIn && isNewBest);
  const hasProof = guestStartToken !== null && finishPayload !== null;
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: !signedIn && hasProof,
    game: "reverse_recall",
    claimKey: runKey,
    signInHref: "/signin?next=/reverse-recall",
    buildSubmission: () =>
      !hasProof
        ? null
        : {
            game: "reverse_recall",
            guest_start_token: guestStartToken,
            levels_completed: finishPayload.levels_completed,
            best_length: finishPayload.best_length,
          },
  });
  const potential = !signedIn
    ? computeGuestPotentialReward(
        {
          game: "reverse_recall",
          levelsCompleted: summary.levelsCompleted,
          bestLength: summary.bestLength,
        },
        riyadhToday,
      )
    : null;

  return (
    <ReverseRecallSurface
      wide={lastRound !== null && expectedReverse !== null}
      aria-label="نتيجة الاستدعاء العكسي"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          انتهت الجلسة
        </h1>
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
                <ArabicCount count={summary.bestLength} unit="digit" />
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

          {signedIn && personalBestLength !== null && personalBestLength > 0 && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              أفضل طول سُجّل لك:{" "}
              <span className="font-semibold text-foreground">
                <ArabicCount count={personalBestLength} unit="digit" />
              </span>
              .
            </p>
          )}

          {signedIn && isNewBest && (
            <Badge variant="secondary" className="h-7 px-3 text-sm">
              <SparklesIcon aria-hidden="true" />
              أفضل طول جديد
            </Badge>
          )}

          <GameProgressionSummary
            signedIn={signedIn}
            summary={resultSummary}
            finishPending={finishPending}
            pendingMessage="جارٍ حفظ نتيجة الجلسة…"
            finishFailure={finishFailure ?? null}
            onRetryFinish={onRetryFinish}
            signInHref="/signin?next=/reverse-recall"
            showGuestSignInCta
            guestConversion={
              potential !== null
                ? {
                    potentialXp: potential.totalPotentialXp,
                    challengeBonusXp: potential.dailyChallengeBonusXp,
                    game: "reverse_recall",
                    action: canClaim ? "claim_and_signin" : "signin",
                    extraNote: canClaim
                      ? "تُحفظ نتيجة هذه الجلسة تلقائيًا عند تسجيل الدخول خلال 15 دقيقة."
                      : undefined,
                    onSignInClick: canClaim ? handleSignInClick : undefined,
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
              onClick={onReplay}
            >
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              جلسة جديدة
            </Button>
            <ShareResultButton
              game="reverse_recall"
              variant="outline"
              className="h-11 min-w-32"
              buildText={() =>
                buildReverseRecallShareText({
                  bestLength: summary.bestLength,
                  siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
                })
              }
            />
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
