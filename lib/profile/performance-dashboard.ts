import type { MeGameAverage, MeRecentDay, MeResponse } from "@/lib/api/me";
import { getWeekday } from "@/lib/game/riyadh-date";
import { formatElapsedTime } from "@/lib/game/share";
import { formatWesternInteger } from "@/lib/home/profile-strip";
import {
  formatProfileDate,
  formatProfileGameBests,
  type ProfileGameBest,
} from "@/lib/profile/profile-view";

export type HeatmapIntensity = 0 | 1 | 2 | 3 | 4;

export interface HeatmapCell {
  readonly day: string;
  readonly formattedDate: string;
  readonly weekday: number;
  readonly weekColumnFromStart: number;
  readonly svgColIndex: number;
  readonly plays: number;
  readonly xp: number;
  readonly level: HeatmapIntensity;
}

export interface RtlActivityHeatmapModel {
  readonly cells: readonly HeatmapCell[];
  readonly weekCount: number;
  readonly activeDays: number;
  readonly totalPlays: number;
  readonly totalXp: number;
}

export interface PerformanceComparisonMetric {
  readonly label: string;
  readonly numberText: string;
  readonly suffix: string | null;
  readonly bidiDir?: "ltr";
}

export interface GamePerformanceComparison {
  readonly game: ProfileGameBest["game"];
  readonly href: string;
  readonly title: string;
  readonly titleBidi: boolean;
  readonly plays: number;
  readonly bestSummary: ProfileGameBest["primaryMetric"];
  readonly averageMetrics: readonly PerformanceComparisonMetric[];
}

export interface PersonalPerformanceDashboardModel {
  readonly heatmap: RtlActivityHeatmapModel;
  readonly comparisons: readonly GamePerformanceComparison[];
}

export function classifyActivityIntensity(plays: number): HeatmapIntensity {
  if (plays <= 0) {
    return 0;
  }
  if (plays === 1) {
    return 1;
  }
  if (plays === 2) {
    return 2;
  }
  if (plays <= 4) {
    return 3;
  }
  return 4;
}

function formatWesternDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Builds an RTL 90-day activity heatmap matrix where weekly columns flow
 * right-to-left (oldest week on the right edge, current week on the left edge)
 * and weekday rows run Sunday (0) → Saturday (6), matching Riyadh cycles.
 */
export function buildRtlActivityHeatmap(
  recentDays: readonly MeRecentDay[],
): RtlActivityHeatmapModel {
  if (recentDays.length === 0) {
    return {
      cells: [],
      weekCount: 0,
      activeDays: 0,
      totalPlays: 0,
      totalXp: 0,
    };
  }

  const firstWeekday = getWeekday(recentDays[0]!.day);
  const rawCells: Array<Omit<HeatmapCell, "svgColIndex">> = [];
  let maxWeekCol = 0;
  let activeDays = 0;
  let totalPlays = 0;
  let totalXp = 0;

  recentDays.forEach((entry, index) => {
    const offsetFromSunday = firstWeekday + index;
    const weekCol = Math.floor(offsetFromSunday / 7);
    const weekday = offsetFromSunday % 7;
    if (weekCol > maxWeekCol) {
      maxWeekCol = weekCol;
    }

    if (entry.plays > 0) {
      activeDays += 1;
    }
    totalPlays += entry.plays;
    totalXp += entry.xp;

    rawCells.push({
      day: entry.day,
      formattedDate: formatProfileDate(entry.day, "medium") ?? entry.day,
      weekday,
      weekColumnFromStart: weekCol,
      plays: entry.plays,
      xp: entry.xp,
      level: classifyActivityIntensity(entry.plays),
    });
  });

  const weekCount = maxWeekCol + 1;
  const cells: HeatmapCell[] = rawCells.map((cell) => ({
    ...cell,
    // Place the oldest week on the right side (higher X) and today's week on the left (X = 0).
    svgColIndex: weekCount - 1 - cell.weekColumnFromStart,
  }));

  return {
    cells,
    weekCount,
    activeDays,
    totalPlays,
    totalXp,
  };
}

function buildAverageMetricsForGame(
  game: ProfileGameBest["game"],
  avg: MeGameAverage | undefined,
): readonly PerformanceComparisonMetric[] {
  if (avg === undefined || avg.plays <= 0) {
    return [];
  }

  const metrics: PerformanceComparisonMetric[] = [];

  if (avg.avgScore !== null) {
    const scoreNumber = formatWesternDecimal(avg.avgScore);
    if (game === "daily_puzzle") {
      metrics.push({
        label: "متوسط المراحل",
        numberText: `${scoreNumber}/6`,
        suffix: "مراحل",
        bidiDir: "ltr",
      });
    } else if (game === "matrix") {
      metrics.push({
        label: "متوسط المستوى",
        numberText: scoreNumber,
        suffix: null,
      });
    } else if (game === "reverse_recall") {
      metrics.push({
        label: "متوسط الطول",
        numberText: scoreNumber,
        suffix: "أرقام",
      });
    } else if (game === "roots") {
      metrics.push({
        label: "متوسط المشتقّات",
        numberText: `${scoreNumber}/15`,
        suffix: null,
        bidiDir: "ltr",
      });
    } else {
      metrics.push({
        label: "متوسط النتيجة",
        numberText: scoreNumber,
        suffix: "نقطة",
      });
    }
  }

  if (avg.avgAccuracy !== null) {
    metrics.push({
      label: "متوسط الدقّة",
      numberText: `${formatWesternDecimal(avg.avgAccuracy)}%`,
      suffix: null,
      bidiDir: "ltr",
    });
  }

  if (avg.avgTimeMs !== null) {
    metrics.push({
      label: "متوسط الوقت",
      numberText: formatElapsedTime(avg.avgTimeMs),
      suffix: null,
      bidiDir: "ltr",
    });
  }

  if (metrics.length === 0) {
    metrics.push({
      label: "إجمالي الجولات",
      numberText: formatWesternInteger(avg.plays),
      suffix: "جولة",
    });
  }

  return metrics;
}

/**
 * Pure selector combining 90-day activity history with personal bests vs.
 * personal averages ("أنت أمام أدائك السابق") strictly scoped to in-game data.
 */
export function buildPersonalPerformanceDashboard(
  me: Pick<MeResponse, "progress" | "recentDays" | "gameAverages">,
): PersonalPerformanceDashboardModel {
  const heatmap = buildRtlActivityHeatmap(me.recentDays);
  const avgByGame = new Map(me.gameAverages.map((row) => [row.game, row]));
  const bests = formatProfileGameBests(me.progress);

  const comparisons: GamePerformanceComparison[] = [];
  for (const best of bests) {
    const progressRow = me.progress.find((row) => row.game === best.game);
    const avgRow = avgByGame.get(best.game);
    const plays = Math.max(progressRow?.plays ?? 0, avgRow?.plays ?? 0);
    if (plays <= 0) {
      continue;
    }

    comparisons.push({
      game: best.game,
      href: best.href,
      title: best.title,
      titleBidi: best.titleBidi,
      plays,
      bestSummary: best.primaryMetric,
      averageMetrics: buildAverageMetricsForGame(best.game, avgRow),
    });
  }

  return {
    heatmap,
    comparisons,
  };
}
