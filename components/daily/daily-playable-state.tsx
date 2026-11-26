import { Badge } from "@/components/ui/badge";
import { DifficultyLegend } from "@/components/difficulty-legend";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { DailyPayload } from "@/lib/game/schemas";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import { DailyBoard } from "./daily-board";
import { DailySurface } from "./daily-surface";

interface DailyPlayableStateProps {
  readonly puzzleDate: CivilDate;
  readonly payload: DailyPayload;
  /** Today's in-progress attempt, restored by the board when present. */
  readonly record: MadarikDailyRecord | null;
}

/**
 * The shell's view of a loaded, unfinished puzzle: its number, the shared
 * difficulty vocabulary, and the interactive board. Reveals, submit, and the
 * mistake counter arrive in M6.5.
 */
export function DailyPlayableState({
  puzzleDate,
  payload,
  record,
}: DailyPlayableStateProps) {
  return (
    <DailySurface aria-label="لغز اليوم">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        <Badge variant="secondary" className="tabular-nums">
          رقم <bdi>{payload.number}</bdi>
        </Badge>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
      </p>
      <DifficultyLegend />
      <DailyBoard puzzle={payload.payload} puzzleDate={puzzleDate} record={record} />
    </DailySurface>
  );
}
