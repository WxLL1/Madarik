import {
  AwardIcon,
  HeartCrackIcon,
  RotateCcwIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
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
  readonly currentDisplayName?: string | null;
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
 * A guest sees the reached level and the pinned sign-in prompt instead of a
 * best claim, since their result is saved nowhere.
 */
export function MatrixGameOverState({
  level,
  bestLevel,
  isNewBest,
  signedIn,
  currentDisplayName,
  finishPending = false,
  finishSummary = null,
  achievementCatalog,
  finishFailure,
  onRetryFinish,
  onReplay,
}: MatrixGameOverStateProps) {
  return (
    <MatrixSurface aria-label="انتهى التدريب">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">انتهى التدريب</h1>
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
      {!signedIn && <GuestSavePrompt />}
      {isNewBest && (
        <Badge variant="secondary" className="h-7 px-3 text-sm">
          <SparklesIcon aria-hidden="true" />
          أفضل مستوى جديد
        </Badge>
      )}
      {signedIn && finishSummary !== null && (
        <div className="flex flex-col gap-3">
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

          <StreakSummary
            current={finishSummary.streak.current}
            best={finishSummary.streak.best}
          />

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
                أعد الحفظ
              </Button>
            )}
        </>
      )}
      <div className="flex justify-center gap-2">
        <Button type="button" size="lg" className="h-11 min-w-32" onClick={onReplay}>
          <RotateCcwIcon data-icon="inline-start" />
          العب مجددًا
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>

      <LeaderboardPanel
        game="matrix"
        currentDisplayName={currentDisplayName}
        signedIn={signedIn}
        deferred={finishPending}
      />
    </MatrixSurface>
  );
}
