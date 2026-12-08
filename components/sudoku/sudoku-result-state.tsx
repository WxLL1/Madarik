import { CheckCircle2Icon, RotateCcwIcon, UnlockIcon } from "lucide-react";
import Link from "next/link";

import { GameProgressionSummary } from "@/components/game-progression-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { formatElapsedTime } from "@/lib/game/share";
import type { SudokuSize } from "@/lib/game/sudoku";
import { SudokuSurface } from "./sudoku-surface";

interface SudokuResultStateProps {
  readonly size: SudokuSize;
  readonly elapsedMs: number;
  readonly signedIn: boolean;
  readonly summary: GameResultSummary | null;
  readonly newlyUnlockedSize: SudokuSize | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onPlayNext: (size: SudokuSize) => void;
}

/**
 * Post-solve result screen (PRD §5.12): displays solve time, server-recorded
 * XP/streak/daily challenge/achievements/newly unlocked size for signed-in
 * players, or the pinned sign-in prompt for guests.
 */
export function SudokuResultState({
  size,
  elapsedMs,
  signedIn,
  summary,
  newlyUnlockedSize,
  achievementCatalog,
  onPlayNext,
}: SudokuResultStateProps) {
  return (
    <SudokuSurface aria-label="نتيجة سودوكو">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">سودوكو</h1>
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
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </SudokuSurface>
  );
}
