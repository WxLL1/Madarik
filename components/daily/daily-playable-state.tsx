import type { CivilDate } from "@/lib/game/riyadh-date";
import type { DailyGameState } from "@/lib/game/daily-connections";
import type { DailyPayload } from "@/lib/game/schemas";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import { DailyBoard } from "./daily-board";

interface DailyPlayableStateProps {
  readonly puzzleDate: CivilDate;
  readonly payload: DailyPayload;
  /** Today's in-progress attempt, restored by the board when present. */
  readonly record: MadarikDailyRecord | null;
  /** Reports every resolved submission to the screen's session layer. */
  readonly onSubmit: (attempt: DailyGameState, timeMs: number) => void;
}

/**
 * The interactive daily board: reveals, submit, and the mistake counter. The
 * static header (title, subtitle, difficulty legend) lives in the screen's
 * shared shell so it persists across the loading→playable swap without
 * remounting (see DailyHeader in daily-screen).
 */
export function DailyPlayableState({
  puzzleDate,
  payload,
  record,
  onSubmit,
}: DailyPlayableStateProps) {
  return (
    <DailyBoard
      puzzle={payload.payload}
      puzzleDate={puzzleDate}
      record={record}
      onSubmit={onSubmit}
    />
  );
}
