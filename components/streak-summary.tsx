import type { MadarikStreakState } from "@/lib/store/schema";

interface StreakSummaryProps {
  readonly streak: MadarikStreakState;
}

/**
 * The one streak sentence shared by the home card and the daily result
 * screen. Counters are bidi-isolated so the Arabic sentence never reorders
 * around them, and a zero streak gets its own copy instead of bare zeros.
 */
export function StreakSummary({ streak }: StreakSummaryProps) {
  if (streak.current === 0) {
    return (
      <p className="text-sm leading-relaxed text-muted-foreground">
        لم تبدأ سلسلتك بعد. أنهِ لغز اليوم لتبدأها.
      </p>
    );
  }

  return (
    <p className="text-sm leading-relaxed text-muted-foreground">
      سلسلتك الحالية: <bdi className="tabular-nums">{streak.current}</bdi>، وأفضل سلسلة:{" "}
      <bdi className="tabular-nums">{streak.best}</bdi>.
    </p>
  );
}

/**
 * The save-relevant guest surface (PRD §5.6): every result screen and home
 * stat shows the pinned sign-in prompt instead of a streak claim — a guest's
 * streak is not saved anywhere, so no number is fabricated for them.
 */
export function StreakGuestPrompt() {
  return (
    <p className="text-sm leading-relaxed text-muted-foreground">
      سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة.
    </p>
  );
}
