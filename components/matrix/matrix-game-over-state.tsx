"use client";

import { HeartCrackIcon, RotateCcwIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";

import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import { buildMatrixShareText } from "@/lib/game/share";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { MatrixSurface } from "./matrix-surface";

interface MatrixGameOverStateProps {
  /** The highest level the player reached this game — the score. */
  readonly level: number;
  /** The recorded best from the server; null for a guest, whose result is
   *  saved nowhere (PRD §5.2, §5.6). */
  readonly bestLevel: number | null;
  /** Whether this game set a best that did not exist before it. */
  readonly isNewBest: boolean;
  readonly signedIn: boolean;
  readonly runKey?: string;
  readonly guestStartToken?: string | null;
  readonly finishPending?: boolean;
  readonly finishSummary?: GameResultSummary | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  /** The failed finish post, when the result could not be recorded. */
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly onRetryFinish?: () => void;
  readonly onReplay: () => void;
}

/**
 * The end of a practice game: score, the server-recorded best, and replay.
 * A guest sees the reached level and the contextual sign-in conversion card
 * instead of a saved claim, while preserving their score across OAuth.
 */
export function MatrixGameOverState({
  level,
  bestLevel,
  isNewBest,
  signedIn,
  runKey = `matrix:${level}`,
  guestStartToken = null,
  finishPending = false,
  finishSummary = null,
  achievementCatalog,
  finishFailure,
  onRetryFinish,
  onReplay,
}: MatrixGameOverStateProps) {
  const riyadhToday = useRiyadhToday();
  const headingRef = useFocusOnTransition(true, runKey);
  useCelebrationConfetti(signedIn && isNewBest);
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: !signedIn && guestStartToken !== null,
    game: "matrix",
    claimKey: runKey,
    signInHref: "/signin?next=/matrix",
    buildSubmission: () =>
      guestStartToken === null
        ? null
        : {
            game: "matrix",
            guest_start_token: guestStartToken,
            best_level: level,
          },
  });
  const potential = !signedIn
    ? computeGuestPotentialReward({ game: "matrix", bestLevel: level }, riyadhToday)
    : null;

  return (
    <MatrixSurface aria-label="انتهى التدريب">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          انتهى التدريب
        </h1>
        <Badge variant="destructive" className="h-7 px-3 text-sm">
          <HeartCrackIcon aria-hidden="true" />
          نفدت الأرواح
        </Badge>
      </div>
      {signedIn && bestLevel !== null ? (
        <p className="leading-relaxed text-muted-foreground">
          وصلتَ إلى المستوى <bdi className="tabular-nums">{level}</bdi>، وأفضل مستوى سُجّل
          لك: <bdi className="tabular-nums font-semibold">{bestLevel}</bdi>.
        </p>
      ) : (
        <p className="leading-relaxed text-muted-foreground">
          وصلتَ إلى المستوى <bdi className="tabular-nums">{level}</bdi>.
        </p>
      )}
      {isNewBest && (
        <Badge variant="secondary" className="h-7 px-3 text-sm">
          <SparklesIcon aria-hidden="true" />
          أفضل مستوى جديد
        </Badge>
      )}
      <GameProgressionSummary
        signedIn={signedIn}
        summary={finishSummary}
        finishPending={finishPending}
        pendingMessage="جارٍ حفظ نتيجة الجلسة…"
        finishFailure={finishFailure ?? null}
        onRetryFinish={onRetryFinish}
        signInHref="/signin?next=/matrix"
        showGuestSignInCta
        guestConversion={
          potential !== null
            ? {
                potentialXp: potential.totalPotentialXp,
                challengeBonusXp: potential.dailyChallengeBonusXp,
                game: "matrix",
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
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" size="lg" className="h-11 min-w-32" onClick={onReplay}>
          <RotateCcwIcon data-icon="inline-start" />
          العب مجددًا
        </Button>
        <ShareResultButton
          game="matrix"
          variant="outline"
          className="h-11 min-w-32"
          buildText={() =>
            buildMatrixShareText({
              bestLevel: level,
              siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
            })
          }
        />
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </MatrixSurface>
  );
}
