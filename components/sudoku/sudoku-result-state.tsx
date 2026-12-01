import {
  AwardIcon,
  CheckCircle2Icon,
  RotateCcwIcon,
  SparklesIcon,
  UnlockIcon,
} from "lucide-react";
import Link from "next/link";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { formatElapsedTime } from "@/lib/game/share";
import type { SudokuSize } from "@/lib/game/sudoku";
import { SudokuSurface } from "./sudoku-surface";

const FALLBACK_ACHIEVEMENT_TITLES: Readonly<Record<string, string>> = {
  first_result: "البداية",
  streak_3: "سلسلة 3",
  streak_7: "سلسلة 7",
  streak_30: "سلسلة 30",
  sudoku_6x6: "سودوكو 6×6",
  sudoku_9x9: "سودوكو 9×9",
};

interface SudokuResultStateProps {
  readonly size: SudokuSize;
  readonly elapsedMs: number;
  readonly signedIn: boolean;
  readonly currentDisplayName?: string | null;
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
  currentDisplayName,
  summary,
  newlyUnlockedSize,
  achievementCatalog,
  onPlayNext,
}: SudokuResultStateProps) {
  const titleByKey = new Map(
    (achievementCatalog ?? []).map((item) => [item.key, item.title]),
  );

  return (
    <SudokuSurface aria-label="نتيجة سودوكو الصغير">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">سودوكو الصغير</h1>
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

      {signedIn && summary !== null ? (
        <div className="flex flex-col gap-3">
          {summary.xp_awarded > 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              نقاط الخبرة المكتسبة:{" "}
              <bdi className="tabular-nums font-semibold text-foreground">
                +{summary.xp_awarded}
              </bdi>{" "}
              نقطة.
            </p>
          ) : summary.base_xp > 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
              <bdi className="tabular-nums">1,000</bdi> نقطة).
            </p>
          ) : null}

          <StreakSummary current={summary.streak.current} best={summary.streak.best} />

          {summary.challenge_credited && (
            <Badge variant="secondary" className="h-7 px-3 text-sm">
              <SparklesIcon aria-hidden="true" />
              أكملتَ التحدّي اليومي (+<bdi className="tabular-nums">50</bdi> نقطة)
            </Badge>
          )}

          {summary.new_milestones.map((days) => (
            <Badge key={days} variant="secondary" className="h-7 px-3 text-sm">
              <SparklesIcon aria-hidden="true" />
              إنجاز سلسلة <bdi className="tabular-nums">{days}</bdi> أيام
            </Badge>
          ))}

          {summary.new_achievements.map((key) => {
            const label =
              titleByKey.get(key) ?? FALLBACK_ACHIEVEMENT_TITLES[key] ?? "إنجاز جديد";
            return (
              <Badge key={key} variant="secondary" className="h-7 px-3 text-sm">
                <AwardIcon aria-hidden="true" />
                إنجاز مفتوح: {label}
              </Badge>
            );
          })}

          {newlyUnlockedSize !== null && (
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
        </div>
      ) : (
        <GuestSavePrompt />
      )}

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

      <LeaderboardPanel
        game="sudoku"
        initialCategory={String(size)}
        currentDisplayName={currentDisplayName}
        signedIn={signedIn}
      />
    </SudokuSurface>
  );
}
