import { Button } from "@/components/ui/button";

interface DailyRolloverPromptProps {
  readonly onRefresh: () => void;
}

/**
 * PRD §10: when Riyadh midnight passes while the page is open, the new day's
 * puzzle is published but the screen keeps the session's day — a player who is
 * mid-game is never yanked out of it. This prompt is the moment they decide to
 * switch; the action is a plain reload, which re-resolves the Riyadh date.
 */
export function DailyRolloverPrompt({ onRefresh }: DailyRolloverPromptProps) {
  return (
    <div className="mx-auto w-full max-w-md px-4 pt-6 lg:max-w-5xl">
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5"
      >
        <p className="text-sm leading-relaxed">
          نُشِر لغز اليوم الجديد. حدّث الصفحة للانتقال إليه.
        </p>
        <Button type="button" size="lg" className="h-11 shrink-0" onClick={onRefresh}>
          تحديث الصفحة
        </Button>
      </div>
    </div>
  );
}
