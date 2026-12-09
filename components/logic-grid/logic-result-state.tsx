"use client";

import { CheckCircle2Icon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";

import { CreateDuelPanel } from "@/components/challenges/create-duel-panel";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import { buildLogicGridShareText, formatElapsedTime } from "@/lib/game/share";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { LogicSurface } from "./logic-surface";

interface LogicResultStateProps {
  readonly puzzleId: number;
  readonly title: string;
  readonly size: LogicGridSize;
  readonly elapsedMs: number;
  readonly signedIn: boolean;
  readonly summary: GameResultSummary | null;
  readonly guestStartToken?: string | null;
  readonly mapping?: number[][] | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onPlayNext: () => void;
}

/**
 * Post-solve result screen for /logic-grid (PRD §5.13): shows puzzle identity,
 * solve time, server-recorded XP/streak/daily-challenge/achievements for
 * signed-in users, or contextual guest conversion + auto-claim across OAuth.
 */
export function LogicResultState({
  puzzleId,
  title,
  size,
  elapsedMs,
  signedIn,
  summary,
  guestStartToken = null,
  mapping = null,
  achievementCatalog,
  onPlayNext,
}: LogicResultStateProps) {
  const riyadhToday = useRiyadhToday();
  const headingRef = useFocusOnTransition(true, `logic-result:${puzzleId}`);
  useCelebrationConfetti(true);
  const hasProof = guestStartToken !== null && mapping !== null;
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: !signedIn && hasProof,
    game: "logic_grid",
    claimKey: `logic:${puzzleId}:${elapsedMs}`,
    signInHref: "/signin?next=/logic-grid",
    buildSubmission: () =>
      !hasProof
        ? null
        : {
            game: "logic_grid",
            guest_start_token: guestStartToken,
            puzzle_id: puzzleId,
            mapping,
          },
  });
  const potential = !signedIn
    ? computeGuestPotentialReward({ game: "logic_grid", size }, riyadhToday)
    : null;

  return (
    <LogicSurface aria-label="نتيجة الألغاز المنطقية">
      <div className="flex items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          الألغاز المنطقية
        </h1>
        <Badge variant="secondary" className="tabular-nums">
          <bdi>
            {size}×{size}
          </bdi>
        </Badge>
      </div>

      <p className="text-base font-medium leading-relaxed text-foreground">
        اللغز: «{title}»
      </p>

      <Badge variant="secondary" className="h-7 px-3 text-sm">
        <CheckCircle2Icon aria-hidden="true" />
        أحسنت! حللت اللغز
      </Badge>

      <p className="text-sm leading-relaxed text-muted-foreground">
        الوقت:{" "}
        <bdi className="tabular-nums font-semibold text-foreground">
          {formatElapsedTime(elapsedMs)}
        </bdi>
        .
      </p>

      <GameProgressionSummary
        signedIn={signedIn}
        summary={summary}
        signInHref="/signin?next=/logic-grid"
        showGuestSignInCta
        guestConversion={
          potential !== null
            ? {
                potentialXp: potential.totalPotentialXp,
                challengeBonusXp: potential.dailyChallengeBonusXp,
                game: "logic_grid",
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
        <Button type="button" size="lg" className="h-11 min-w-32" onClick={onPlayNext}>
          <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
          لغز جديد
        </Button>
        <ShareResultButton
          game="logic_grid"
          variant="outline"
          className="h-11 min-w-32"
          buildText={() =>
            buildLogicGridShareText({
              title,
              size,
              timeMs: elapsedMs,
              siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
            })
          }
        />
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>

      {mapping !== null && (
        <CreateDuelPanel
          signedIn={signedIn}
          payload={{
            game: "logic_grid",
            puzzle_id: puzzleId,
            mapping,
            time_ms: elapsedMs,
          }}
        />
      )}
    </LogicSurface>
  );
}
