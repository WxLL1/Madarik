"use client";

import { CheckCircle2Icon, RotateCcwIcon, UnlockIcon } from "lucide-react";
import Link from "next/link";

import { CreateDuelPanel } from "@/components/challenges/create-duel-panel";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import { buildSudokuShareText, formatElapsedTime } from "@/lib/game/share";
import type { SudokuSize } from "@/lib/game/sudoku-core";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { SudokuSurface } from "./sudoku-surface";

interface SudokuResultStateProps {
  readonly size: SudokuSize;
  readonly elapsedMs: number;
  readonly signedIn: boolean;
  readonly summary: GameResultSummary | null;
  readonly newlyUnlockedSize: SudokuSize | null;
  readonly challengeToken?: string | null;
  readonly solution?: readonly number[] | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onPlayNext: (size: SudokuSize) => void;
}

/**
 * Post-solve result screen (PRD §5.12): displays solve time, server-recorded
 * XP/streak/daily challenge/achievements/newly unlocked size for signed-in
 * players, or contextual guest conversion + auto-claim across OAuth.
 */
export function SudokuResultState({
  size,
  elapsedMs,
  signedIn,
  summary,
  newlyUnlockedSize,
  challengeToken = null,
  solution = null,
  achievementCatalog,
  onPlayNext,
}: SudokuResultStateProps) {
  const riyadhToday = useRiyadhToday();
  const headingRef = useFocusOnTransition(true, `${size}:${elapsedMs}`);
  useCelebrationConfetti(true);
  const hasProof = challengeToken !== null && solution !== null;
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: !signedIn && hasProof,
    game: "sudoku",
    claimKey: challengeToken ?? `sudoku:${size}:${elapsedMs}`,
    signInHref: "/signin?next=/sudoku",
    buildSubmission: () =>
      !hasProof
        ? null
        : {
            game: "sudoku",
            challenge_token: challengeToken,
            solution: [...solution],
          },
    buildDirectFallbackProof: () =>
      !hasProof
        ? null
        : {
            kind: "sudoku",
            challenge_token: challengeToken,
            solution: [...solution],
          },
  });
  const potential = !signedIn
    ? computeGuestPotentialReward({ game: "sudoku", size }, riyadhToday)
    : null;

  return (
    <SudokuSurface aria-label="نتيجة سودوكو">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          سودوكو
        </h1>
        <Badge variant="secondary" className="tabular-nums">
          <bdi>
            {size}×{size}
          </bdi>
        </Badge>
      </div>

      <Badge variant="secondary" className="h-7 px-3 text-sm">
        <CheckCircle2Icon aria-hidden="true" />
        أحسنت! حللت الشبكة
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
        signInHref="/signin?next=/sudoku"
        showGuestSignInCta
        guestConversion={
          potential !== null
            ? {
                potentialXp: potential.totalPotentialXp,
                challengeBonusXp: potential.dailyChallengeBonusXp,
                game: "sudoku",
                action: canClaim ? "claim_and_signin" : "signin",
                extraNote: canClaim
                  ? "تُحفظ نتيجة هذه الجولة تلقائيًا عند تسجيل الدخول خلال 15 دقيقة."
                  : undefined,
                onSignInClick: canClaim ? handleSignInClick : undefined,
              }
            : undefined
        }
        achievementCatalog={achievementCatalog}
      >
        {summary !== null && newlyUnlockedSize !== null && (
          <Alert>
            <UnlockIcon aria-hidden="true" />
            <AlertTitle>
              تم فتح شبكة{" "}
              <bdi className="tabular-nums">
                {newlyUnlockedSize}×{newlyUnlockedSize}
              </bdi>
              !
            </AlertTitle>
          </Alert>
        )}
      </GameProgressionSummary>

      <div className="flex flex-wrap justify-center gap-2">
        {newlyUnlockedSize !== null && (
          <Button
            type="button"
            size="lg"
            className="h-11 min-w-32"
            onClick={() => onPlayNext(newlyUnlockedSize)}
          >
            <UnlockIcon data-icon="inline-start" aria-hidden="true" />
            جرّب{" "}
            <bdi className="tabular-nums">
              {newlyUnlockedSize}×{newlyUnlockedSize}
            </bdi>
          </Button>
        )}
        <Button
          type="button"
          variant={newlyUnlockedSize !== null ? "outline" : "default"}
          size="lg"
          className="h-11 min-w-32"
          onClick={() => onPlayNext(size)}
        >
          <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
          لغز جديد
        </Button>
        <ShareResultButton
          game="sudoku"
          variant="outline"
          className="h-11 min-w-32"
          buildText={() =>
            buildSudokuShareText({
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

      {challengeToken !== null && solution !== null && (
        <CreateDuelPanel
          signedIn={signedIn}
          payload={{
            game: "sudoku",
            challenge_token: challengeToken,
            solution: [...solution],
            time_ms: elapsedMs,
          }}
        />
      )}
    </SudokuSurface>
  );
}
