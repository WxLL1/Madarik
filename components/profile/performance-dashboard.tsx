"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { ActivityIcon, BarChart3Icon, ChevronRightIcon } from "lucide-react";
import { cn } from "cn";

import { ArabicCount } from "@/components/arabic-count";
import type { MeResponse } from "@/lib/api/me";
import type { ArabicCountForms } from "@/lib/arabic-format";
import {
  buildPersonalPerformanceDashboard,
  type HeatmapIntensity,
} from "@/lib/profile/performance-dashboard";

const HEATMAP_CELL_SIZE = 13;
const HEATMAP_CELL_GAP = 3;
const HEATMAP_STRIDE = HEATMAP_CELL_SIZE + HEATMAP_CELL_GAP;
const HEATMAP_ROWS = 7;

const ROUND_COUNT_FORMS: ArabicCountForms = {
  one: "جولة واحدة",
  two: "جولتان",
  twoOblique: "جولتين",
  few: "جولات",
  many: "جولةً",
  hundred: "جولة",
};

const LEVEL_STYLES: Record<
  HeatmapIntensity,
  { readonly fill: string; readonly fillOpacity: number; readonly label: string }
> = {
  0: { fill: "var(--muted)", fillOpacity: 1, label: "لا توجد جولات" },
  1: { fill: "var(--primary)", fillOpacity: 0.25, label: "جولة واحدة" },
  2: { fill: "var(--primary)", fillOpacity: 0.5, label: "جولتان" },
  3: { fill: "var(--primary)", fillOpacity: 0.75, label: "3 إلى 4 جولات" },
  4: { fill: "var(--primary)", fillOpacity: 1, label: "5 جولات فأكثر" },
};

interface PerformanceDashboardProps {
  readonly me: MeResponse;
}

/**
 * "You vs. Past You" profile section (E9.4):
 * - 90-day RTL SVG activity heatmap (oldest weeks on the right, today on the left)
 * - Per-game personal averages compared directly against personal bests
 * All copy strictly describes in-game records and play history (PRD §2).
 */
export function PerformanceDashboard({ me }: PerformanceDashboardProps) {
  const baseId = useId();
  const model = useMemo(() => buildPersonalPerformanceDashboard(me), [me]);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const selectedCell = useMemo(() => {
    if (selectedDay !== null) {
      const match = model.heatmap.cells.find((cell) => cell.day === selectedDay);
      if (match !== undefined) {
        return match;
      }
    }
    return model.heatmap.cells[model.heatmap.cells.length - 1] ?? null;
  }, [model.heatmap.cells, selectedDay]);

  const svgWidth = Math.max(
    HEATMAP_CELL_SIZE,
    model.heatmap.weekCount * HEATMAP_STRIDE - HEATMAP_CELL_GAP,
  );
  const svgHeight = HEATMAP_ROWS * HEATMAP_STRIDE - HEATMAP_CELL_GAP;

  return (
    <section
      aria-labelledby={`${baseId}-heading`}
      className="flex flex-col gap-5 rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-primary">
          <BarChart3Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold">أنت أمام سجلك السابق</span>
        </div>
        <h2
          id={`${baseId}-heading`}
          className="text-xl font-semibold leading-snug text-foreground"
        >
          لوحة الأداء الشخصي
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          سجلّ جولاتك خلال آخر <bdi className="tabular-nums">90</bdi> يومًا ومقارنة
          متوسطاتك بأفضل نتائجك المسجّلة.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border/70 bg-background px-3.5 py-2.5">
          <span className="text-xs text-muted-foreground">أيام اللعب (90 يومًا)</span>
          <p className="mt-0.5 text-base font-bold text-foreground">
            <bdi dir="ltr" className="tabular-nums">
              {model.heatmap.activeDays} / 90
            </bdi>
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-background px-3.5 py-2.5">
          <span className="text-xs text-muted-foreground">الجولات خلال 90 يومًا</span>
          <p className="mt-0.5 text-base font-bold text-foreground">
            <ArabicCount count={model.heatmap.totalPlays} unit={ROUND_COUNT_FORMS} />
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-background px-3.5 py-2.5">
          <span className="text-xs text-muted-foreground">نقاط الخبرة (90 يومًا)</span>
          <p className="mt-0.5 text-base font-bold text-foreground">
            <ArabicCount count={model.heatmap.totalXp} unit="point" />
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ActivityIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-foreground">
              خريطة النشاط اليومي (<bdi className="tabular-nums">90</bdi> يومًا)
            </h3>
          </div>

          <div
            aria-hidden="true"
            className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
          >
            <span>أقل</span>
            {([0, 1, 2, 3, 4] as const).map((level) => (
              <span
                key={level}
                className="inline-block size-3 rounded-[3px] border border-border/60"
                style={{
                  backgroundColor: LEVEL_STYLES[level].fill,
                  opacity: LEVEL_STYLES[level].fillOpacity,
                }}
              />
            ))}
            <span>أكثر</span>
          </div>
        </div>

        {model.heatmap.weekCount > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>قبل 90 يومًا</span>
              <span>اليوم</span>
            </div>

            <div className="flex items-stretch gap-2.5">
              <div
                aria-hidden="true"
                className="hidden shrink-0 flex-col justify-between py-0.5 text-[11px] text-muted-foreground sm:flex"
              >
                <span>الأحد</span>
                <span>الثلاثاء</span>
                <span>الخميس</span>
                <span>السبت</span>
              </div>

              <svg
                role="img"
                aria-label="خريطة النشاط اليومي لآخر تسعين يومًا من اليمين إلى اليسار"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="h-auto w-full max-w-xl"
              >
                {model.heatmap.cells.map((cell) => {
                  const x = cell.svgColIndex * HEATMAP_STRIDE;
                  const y = cell.weekday * HEATMAP_STRIDE;
                  const style = LEVEL_STYLES[cell.level];
                  const isSelected = selectedCell?.day === cell.day;

                  return (
                    <rect
                      key={cell.day}
                      x={x}
                      y={y}
                      width={HEATMAP_CELL_SIZE}
                      height={HEATMAP_CELL_SIZE}
                      rx={3}
                      ry={3}
                      fill={style.fill}
                      fillOpacity={style.fillOpacity}
                      stroke={isSelected ? "var(--foreground)" : "var(--border)"}
                      strokeOpacity={isSelected ? 0.85 : 0.4}
                      strokeWidth={isSelected ? 1.25 : 0.6}
                      tabIndex={0}
                      role="button"
                      aria-label={`${cell.formattedDate}: ${cell.plays} جولات، ${cell.xp} نقطة خبرة`}
                      onClick={() => setSelectedDay(cell.day)}
                      onFocus={() => setSelectedDay(cell.day)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedDay(cell.day);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      <title>{`${cell.formattedDate}: ${cell.plays} جولات · ${cell.xp} نقطة`}</title>
                    </rect>
                  );
                })}
              </svg>
            </div>

            {selectedCell !== null ? (
              <p
                aria-live="polite"
                className="text-xs leading-relaxed text-muted-foreground"
              >
                <span className="font-semibold text-foreground">
                  <bdi>{selectedCell.formattedDate}</bdi>:
                </span>{" "}
                {selectedCell.plays > 0 ? (
                  <>
                    <ArabicCount count={selectedCell.plays} unit={ROUND_COUNT_FORMS} />{" "}
                    · <ArabicCount count={selectedCell.xp} unit="point" />
                  </>
                ) : (
                  "لم تُسجَّل جولات في هذا اليوم."
                )}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold leading-snug text-foreground">
          مقارنة المتوسطات بالأفضل
        </h3>

        {model.comparisons.length === 0 ? (
          <p className="rounded-lg border border-border/70 bg-background px-4 py-3 text-sm leading-relaxed text-muted-foreground">
            أكمل جولة واحدة في أي تحدٍّ لتظهر هنا متوسطاتك الشخصية مقابل أفضل نتائجك.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {model.comparisons.map((item) => (
              <li key={item.game}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className={cn(
                    "flex h-full flex-col gap-3 rounded-xl border border-border/70 bg-background p-4 outline-offset-2 motion-safe:transition-[border-color,background-color] focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)_and_(pointer:fine)]:hover:border-primary/40",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {item.titleBidi ? <bdi>{item.title}</bdi> : item.title}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <ArabicCount count={item.plays} unit={ROUND_COUNT_FORMS} />
                      <ChevronRightIcon
                        className="size-3.5 text-primary rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-2.5 text-xs">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-muted-foreground">أفضل سجلّ</span>
                      {item.bestSummary !== null ? (
                        <span className="text-sm font-bold text-foreground">
                          <bdi className="tabular-nums">
                            {item.bestSummary.numberText}
                          </bdi>
                          {item.bestSummary.suffix !== null
                            ? ` ${item.bestSummary.suffix}`
                            : null}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground">متوسطك</span>
                      <div className="flex flex-col gap-0.5">
                        {item.averageMetrics.map((metric) => (
                          <span key={metric.label} className="text-foreground">
                            <span className="text-muted-foreground">
                              {metric.label}:{" "}
                            </span>
                            <bdi
                              dir={metric.bidiDir}
                              className="font-semibold tabular-nums text-primary"
                            >
                              {metric.numberText}
                            </bdi>
                            {metric.suffix !== null ? ` ${metric.suffix}` : null}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
