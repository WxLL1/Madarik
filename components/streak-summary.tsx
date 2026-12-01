/**
 * The one streak sentence shared by the home card and the daily result
 * screen. Counters are bidi-isolated so the Arabic sentence never reorders
 * around them, and a zero streak gets its own copy instead of bare zeros.
 */
export function StreakSummary({
  current,
  best,
}: {
  readonly current: number;
  readonly best: number;
}) {
  if (current === 0) {
    return (
      <p className="text-sm leading-relaxed text-muted-foreground">
        لم تبدأ سلسلتك بعد. أنهِ أيّ تحدٍّ اليوم لتبدأها.
      </p>
    );
  }

  return (
    <p className="text-sm leading-relaxed text-muted-foreground">
      سلسلتك الحالية: <bdi className="tabular-nums">{current}</bdi>، وأفضل سلسلة:{" "}
      <bdi className="tabular-nums">{best}</bdi>.
    </p>
  );
}
