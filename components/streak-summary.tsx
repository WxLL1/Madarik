"use client";

import { useEffect, useState } from "react";
import { ClockIcon, SnowflakeIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatCountdown, formatLocalizedRiyadhMidnight } from "@/lib/daily/countdown";
import {
  addCivilDays,
  getNextRiyadhMidnight,
  getRiyadhToday,
} from "@/lib/game/riyadh-date";
import { isStreakAtRisk } from "@/lib/progression/streak";

/**
 * The one streak sentence shared by the home card, profile page, and post-game
 * summaries. Counters are bidi-isolated so the Arabic prose never reorders around
 * numbers, while streak freeze count and localized At-Risk countdowns only
 * render cleanly after client mount.
 */
export function StreakSummary({
  current,
  best,
  lastDay = null,
  freezesAvailable = 0,
  timezone = null,
}: {
  readonly current: number;
  readonly best: number;
  readonly lastDay?: string | null;
  readonly freezesAvailable?: number;
  readonly timezone?: string | null;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const needsRiskClock = current > 0 && lastDay !== null;

  useEffect(() => {
    if (!needsRiskClock) {
      return;
    }

    const syncClock = () => setNowMs(Date.now());
    const initialFrame = window.requestAnimationFrame(syncClock);
    const interval = window.setInterval(syncClock, 1000);
    return () => {
      window.cancelAnimationFrame(initialFrame);
      window.clearInterval(interval);
    };
  }, [needsRiskClock]);

  const nowDate = nowMs !== null ? new Date(nowMs) : null;
  const riyadhToday = nowDate !== null ? getRiyadhToday(nowDate) : null;
  const atRisk =
    riyadhToday !== null &&
    isStreakAtRisk({
      currentStreak: current,
      lastDay,
      freezesAvailable,
      today: riyadhToday,
    });
  const freezeBridged =
    atRisk &&
    riyadhToday !== null &&
    freezesAvailable > 0 &&
    lastDay === addCivilDays(riyadhToday, -2);
  const remainingMs =
    nowDate !== null
      ? Math.max(0, getNextRiyadhMidnight(nowDate).getTime() - nowDate.getTime())
      : null;
  const localizedMidnight =
    nowDate !== null && timezone !== null
      ? formatLocalizedRiyadhMidnight(nowDate, timezone)
      : null;

  return (
    <div className="flex flex-col gap-1.5">
      {current === 0 ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          لم تبدأ سلسلتك بعد. أنهِ أيّ تحدٍّ اليوم لتبدأها.
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          سلسلتك الحالية: <bdi className="tabular-nums">{current}</bdi>، وأفضل سلسلة:{" "}
          <bdi className="tabular-nums">{best}</bdi>.
        </p>
      )}

      {freezesAvailable > 0 && (
        <Badge
          variant="outline"
          className="h-6 self-start border-d1/50 bg-d1-soft px-2 text-xs text-foreground"
        >
          <SnowflakeIcon aria-hidden="true" />
          <span>
            تجميد السلسلة: <bdi className="tabular-nums">{freezesAvailable}</bdi>
          </span>
        </Badge>
      )}

      {atRisk && remainingMs !== null && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-d1/40 bg-d1-soft/70 px-2.5 py-2 text-xs leading-relaxed text-foreground"
        >
          <ClockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <p>
            {freezeBridged
              ? "سلسلتك محمية بتجميد واحد — العب خلال "
              : "سلسلتك معرضة للانقطاع — العب خلال "}
            <bdi className="tabular-nums font-semibold">
              {formatCountdown(remainingMs)}
            </bdi>
            {localizedMidnight !== null ? (
              <>
                {" "}
                (قبل{" "}
                <bdi className="tabular-nums font-semibold">
                  {localizedMidnight}
                </bdi>{" "}
                بتوقيتك)
              </>
            ) : (
              " (قبل منتصف الليل بتوقيت الرياض)"
            )}
            .
          </p>
        </div>
      )}
    </div>
  );
}
