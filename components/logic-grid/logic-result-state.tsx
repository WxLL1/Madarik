import { CheckCircle2Icon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";

import { GameProgressionSummary } from "@/components/game-progression-summary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import type { LogicGridSize } from "@/lib/game/logic-grid";
import { formatElapsedTime } from "@/lib/game/share";
import { LogicSurface } from "./logic-surface";

interface LogicResultStateProps {
  readonly title: string;
  readonly size: LogicGridSize;
  readonly elapsedMs: number;
  readonly signedIn: boolean;
  readonly summary: GameResultSummary | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onPlayNext: () => void;
}

/**
 * Post-solve result screen for /logic-grid (PRD §5.13): shows puzzle identity,
 * solve time, server-recorded XP/streak/daily-challenge/achievements for
 * signed-in users, or the pinned sign-in prompt for guests.
 */
export function LogicResultState({
  title,
  size,
  elapsedMs,
  signedIn,
  summary,
  achievementCatalog,
  onPlayNext,
}: LogicResultStateProps) {
  return (
    <LogicSurface aria-label="نتيجة الألغاز المنطقية">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">الألغاز المنطقية</h1>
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
        achievementCatalog={achievementCatalog}
      />

      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" size="lg" className="h-11 min-w-32" onClick={onPlayNext}>
          <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
          لغز جديد
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </LogicSurface>
  );
}
