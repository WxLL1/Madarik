"use client";

import { RotateCcwIcon, TriangleAlertIcon, UnlockIcon } from "lucide-react";
import Link from "next/link";

import { ArabicCount } from "@/components/arabic-count";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import type {
  NBackLevel,
  NBackPromotionEvaluation,
  NBackSessionSummary,
} from "@/lib/game/n-back";
import { buildNBackShareText } from "@/lib/game/share";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { formatRemainingNBackSessionsPhrase } from "@/lib/n-back/fetch-nback-state";
import { NBACK_PROMOTION_ACCURACY } from "@/lib/progression/adaptive";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { NBackSurface } from "./nback-surface";

function formatAccuracyPercent(accuracy: number): string {
  if (Number.isInteger(accuracy)) {
    return `${accuracy}%`;
  }
  return `${accuracy.toFixed(2).replace(/\.?0+$/, "")}%`;
}

interface NBackResultStateProps {
  readonly summary: NBackSessionSummary;
  readonly runKey?: string;
  readonly guestStartToken?: string | null;
  readonly finishPayload?: {
    readonly level: NBackLevel;
    readonly correct: number;
    readonly decisions: number;
  } | null;
  readonly signedIn: boolean;
  readonly finishPending: boolean;
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly resultSummary: GameResultSummary | null;
  readonly promotion: NBackPromotionEvaluation | null;
  readonly isNewBest?: boolean;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onRetryFinish?: () => void;
  readonly onReplay: (level: NBackLevel) => void;
  readonly onBackToStart: () => void;
}

/**
 * Post-session accuracy breakdown and progression result for /n-back
 * (PRD §5.14): shows signal-detection accuracy, server-recorded XP/streak/
 * daily-challenge/achievements and 2→3 promotion for signed-in users, or
 * contextual guest conversion + auto-claim across OAuth.
 */
export function NBackResultState({
  summary,
  runKey = `nback:${summary.level}:${summary.correct}:${summary.decisions}`,
  guestStartToken = null,
  finishPayload = null,
  signedIn,
  finishPending,
  finishFailure,
  resultSummary,
  promotion,
  isNewBest = false,
  achievementCatalog,
  onRetryFinish,
  onReplay,
  onBackToStart,
}: NBackResultStateProps) {
  const riyadhToday = useRiyadhToday();
  const headingRef = useFocusOnTransition(true, runKey);
  useCelebrationConfetti(signedIn && (isNewBest || promotion?.promoted === true));
  const hasProof =
    summary.canRecordResult && guestStartToken !== null && finishPayload !== null;
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: !signedIn && hasProof,
    game: "n_back",
    claimKey: runKey,
    signInHref: "/signin?next=/n-back",
    buildSubmission: () =>
      !hasProof
        ? null
        : {
            game: "n_back",
            guest_start_token: guestStartToken,
            level: finishPayload.level,
            correct: finishPayload.correct,
            decisions: finishPayload.decisions,
          },
  });
  const potential =
    !signedIn && summary.canRecordResult
      ? computeGuestPotentialReward(
          {
            game: "n_back",
            level: summary.level,
            correct: summary.correct,
            decisions: summary.decisions,
            accuracy: summary.accuracy,
          },
          riyadhToday,
        )
      : null;
  return (
    <NBackSurface aria-label="نتيجة جلسة N-Back">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          نتيجة <bdi>N-Back</bdi>
        </h1>
        <Badge variant="secondary" className="tabular-nums">
          <bdi>{summary.level}-Back</bdi>
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
        <span className="text-sm font-medium leading-relaxed text-muted-foreground">
          دقّة الجلسة
        </span>
        <span className="text-2xl font-bold leading-snug text-foreground">
          <bdi className="tabular-nums">{formatAccuracyPercent(summary.accuracy)}</bdi>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">
            إصابات التطابق
          </p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.hits}</bdi>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">رفض صحيح</p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.correctRejections}</bdi>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">إخفاق</p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.misses}</bdi>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">إنذار خاطئ</p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.falseAlarms}</bdi>
          </p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        الإجابات الصحيحة:{" "}
        <bdi className="tabular-nums font-semibold text-foreground">
          {summary.correct}
        </bdi>{" "}
        من أصل <ArabicCount count={summary.decisions} unit="decision" />
        {summary.unanswered > 0 ? (
          <>
            {" "}
            (و<bdi className="tabular-nums">{summary.unanswered}</bdi> دون إجابة)
          </>
        ) : null}
        .
      </p>

      {!summary.canRecordResult ? (
        <Alert>
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>
            لم تُسجَّل أي إجابة في هذه الجلسة، لذا لم يُحفظ أي تقدّم أو نقاط خبرة.
          </AlertTitle>
        </Alert>
      ) : (
        <GameProgressionSummary
          signedIn={signedIn}
          summary={resultSummary}
          finishPending={finishPending}
          pendingMessage="جارٍ حفظ نتيجة الجلسة…"
          finishFailure={finishFailure ?? null}
          onRetryFinish={onRetryFinish}
          signInHref="/signin?next=/n-back"
          showGuestSignInCta
          guestConversion={
            potential !== null
              ? {
                  potentialXp: potential.totalPotentialXp,
                  challengeBonusXp: potential.dailyChallengeBonusXp,
                  game: "n_back",
                  action: canClaim ? "claim_and_signin" : "signin",
                  extraNote: canClaim
                    ? "تُحفظ نتيجة هذه الجلسة تلقائيًا عند تسجيل الدخول خلال 15 دقيقة."
                    : undefined,
                  onSignInClick: canClaim ? handleSignInClick : undefined,
                }
              : undefined
          }
          achievementCatalog={achievementCatalog}
        >
          {resultSummary !== null &&
            (promotion !== null && promotion.promoted ? (
              <Alert>
                <UnlockIcon aria-hidden="true" />
                <AlertTitle>
                  تهانينا! فتحتَ مستوى <bdi className="tabular-nums">3-Back</bdi> بعد
                  إتمام <bdi className="tabular-nums">3</bdi> جلسات بدقة{" "}
                  <bdi className="tabular-nums">{NBACK_PROMOTION_ACCURACY}%</bdi> أو
                  أعلى.
                </AlertTitle>
              </Alert>
            ) : summary.level === 2 &&
              promotion !== null &&
              promotion.unlockedLevel < 3 ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                لفتح <bdi className="tabular-nums">3-Back</bdi>: يتبقّى{" "}
                <bdi className="tabular-nums">
                  {formatRemainingNBackSessionsPhrase(
                    promotion.sessionsRemainingToPromote,
                  )}
                </bdi>{" "}
                من <bdi className="tabular-nums">2-Back</bdi> بدقة{" "}
                <bdi className="tabular-nums">{NBACK_PROMOTION_ACCURACY}%</bdi> أو أعلى.
              </p>
            ) : null)}
        </GameProgressionSummary>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {signedIn && promotion?.promoted && (
          <Button
            type="button"
            size="lg"
            className="h-11 min-w-32"
            onClick={() => onReplay(3)}
          >
            <UnlockIcon data-icon="inline-start" aria-hidden="true" />
            جرّب <bdi className="tabular-nums">3-Back</bdi>
          </Button>
        )}
        <Button
          type="button"
          variant={signedIn && promotion?.promoted ? "outline" : "default"}
          size="lg"
          className="h-11 min-w-32"
          onClick={() => onReplay(summary.level)}
        >
          <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
          جلسة جديدة
        </Button>
        <ShareResultButton
          game="n_back"
          variant="outline"
          className="h-11 min-w-32"
          buildText={() =>
            buildNBackShareText({
              level: summary.level,
              accuracy: summary.accuracy,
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
          تغيير المستوى
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </NBackSurface>
  );
}
