"use client";

import Link from "next/link";
import { CircleCheckIcon, CircleXIcon, RotateCcwIcon } from "lucide-react";

import { CreateDuelPanel } from "@/components/challenges/create-duel-panel";
import { DailyGroupBand } from "@/components/daily/daily-group-band";
import { GameProgressionSummary } from "@/components/game-progression-summary";
import { ShareResultButton } from "@/components/share-result-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import { publicEnv } from "@/lib/env";
import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import type { Difficulty, Puzzle } from "@/lib/game/schemas";
import { buildWordConnectionsShareText, formatElapsedTime } from "@/lib/game/share";
import { useCelebrationConfetti } from "@/lib/hooks/use-celebration-confetti";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import type { MeResponse } from "@/lib/api/me";
import type { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { WordConnectionsSurface } from "./word-connections-surface";

export interface CompletedWordConnectionsRun {
  readonly puzzleId: string;
  readonly puzzle: Puzzle;
  readonly sessionToken: string | null;
  readonly guestStartToken: string | null;
  readonly outcome: "win" | "loss";
  readonly mistakes: number;
  readonly guesses: readonly (readonly Difficulty[])[];
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
}

export function WordConnectionsResultView({
  completed,
  round,
  signedIn,
  finishPending,
  finishFailureCode,
  canClaim,
  potential,
  achievementCatalog,
  onSignInClick,
  onRetryFinish,
  onLoadNewPuzzle,
}: {
  readonly completed: CompletedWordConnectionsRun;
  readonly round: number;
  readonly signedIn: boolean;
  readonly finishPending: boolean;
  readonly finishFailureCode: GamePostErrorCode | null;
  readonly canClaim: boolean;
  readonly potential: ReturnType<typeof computeGuestPotentialReward> | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onSignInClick: React.MouseEventHandler<HTMLAnchorElement>;
  readonly onRetryFinish: () => void;
  readonly onLoadNewPuzzle: (puzzleId: string) => void;
}) {
  const won = completed.outcome === "win";
  const headingRef = useFocusOnTransition(
    true,
    `wc-result:${completed.puzzleId}:${round}`,
  );
  useCelebrationConfetti(won);

  return (
    <WordConnectionsSurface wide aria-label="نتيجة الربط اللغوي">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug outline-none"
        >
          الربط اللغوي
        </h1>
        <Badge variant={won ? "secondary" : "destructive"} className="h-7 px-3 text-sm">
          {won ? (
            <CircleCheckIcon aria-hidden="true" />
          ) : (
            <CircleXIcon aria-hidden="true" />
          )}
          {won ? "أحسنت! حللت اللغز" : "انتهت المحاولات"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            الوقت:{" "}
            <bdi className="tabular-nums font-semibold text-foreground">
              {formatElapsedTime(completed.elapsedMs)}
            </bdi>
            ، والأخطاء: <bdi className="tabular-nums">{completed.mistakes}</bdi> من{" "}
            <bdi className="tabular-nums">{MAX_DAILY_MISTAKES}</bdi>.
          </p>

          <GameProgressionSummary
            signedIn={signedIn}
            summary={completed.summary}
            finishPending={finishPending}
            finishFailure={
              finishFailureCode !== null ? { code: finishFailureCode } : null
            }
            onRetryFinish={completed.sessionToken !== null ? onRetryFinish : undefined}
            signInHref="/signin?next=/word-connections"
            showGuestSignInCta
            guestConversion={
              potential !== null
                ? {
                    potentialXp: potential.totalPotentialXp,
                    challengeBonusXp: potential.dailyChallengeBonusXp,
                    embedded: true,
                    game: "word_connections",
                    action: canClaim ? "claim_and_signin" : "signin",
                    extraNote: canClaim ? (
                      <>
                        تُحفظ نتيجة هذه الجولة تلقائيًا عند تسجيل الدخول خلال{" "}
                        <bdi className="tabular-nums">15</bdi> دقيقة.
                      </>
                    ) : undefined,
                    onSignInClick: canClaim ? onSignInClick : undefined,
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
              onClick={() => onLoadNewPuzzle(completed.puzzleId)}
            >
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              لغز جديد
            </Button>
            <ShareResultButton
              game="word_connections"
              variant="outline"
              label="شارك النتيجة"
              className="h-11 min-w-32"
              buildText={() =>
                buildWordConnectionsShareText({
                  guesses: completed.guesses,
                  mistakes: completed.mistakes,
                  timeMs: completed.elapsedMs,
                  siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
                })
              }
            />
            <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
              <Link href="/">الصفحة الرئيسية</Link>
            </Button>
          </div>

          <CreateDuelPanel
            signedIn={signedIn}
            payload={{
              game: "word_connections",
              puzzle_id: completed.puzzleId,
              outcome: completed.outcome,
              mistakes: completed.mistakes,
              time_ms: completed.elapsedMs,
            }}
          />
        </div>

        <div className="flex flex-col gap-2" aria-label="الحل الكامل">
          {completed.puzzle.groups.map((group) => (
            <DailyGroupBand key={group.difficulty} group={group} />
          ))}
        </div>
      </div>
    </WordConnectionsSurface>
  );
}
