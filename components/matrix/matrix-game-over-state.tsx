import { HeartCrackIcon, RotateCcwIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";

import { GameProgressionSummary } from "@/components/game-progression-summary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type GamePostErrorCode } from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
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
        finishFailure={finishFailure ?? null}
        onRetryFinish={onRetryFinish}
        signInHref="/signin?next=/matrix"
        achievementCatalog={achievementCatalog}
      />
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" size="lg" className="h-11 min-w-32" onClick={onReplay}>
          <RotateCcwIcon data-icon="inline-start" />
          العب مجددًا
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </MatrixSurface>
  );
}
