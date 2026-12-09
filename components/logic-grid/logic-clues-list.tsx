"use client";

import { useId, useState } from "react";
import { ChevronDownIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import type { LogicClue } from "@/lib/game/logic-grid-core";

interface LogicCluesListProps {
  readonly clues: readonly LogicClue[];
  readonly violatedIndices: readonly number[];
  readonly collapsibleOnMobile?: boolean;
}

/**
 * Ordered list of MSA clues with live client-side violation indicators
 * (PRD §5.13). Contradicted clues combine destructive tint, border, icon,
 * and text status so hints never depend on color alone.
 */
export function LogicCluesList({
  clues,
  violatedIndices,
  collapsibleOnMobile = false,
}: LogicCluesListProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const cluesListId = useId();
  const violatedSet = new Set(violatedIndices);

  const countBadge =
    violatedSet.size > 0 ? (
      <Badge variant="destructive" className="gap-1 tabular-nums">
        <TriangleAlertIcon aria-hidden="true" />
        <bdi>{violatedSet.size}</bdi> تعارض
      </Badge>
    ) : (
      <Badge variant="secondary" className="tabular-nums">
        <bdi>{clues.length}</bdi> معطيات
      </Badge>
    );

  return (
    <section
      aria-label="معطيات اللغز"
      className="flex flex-col gap-3 rounded-xl border bg-card p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold leading-snug">المعطيات</h2>
          {countBadge}
        </div>
        {collapsibleOnMobile && (
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls={cluesListId}
            aria-label={mobileOpen ? "إخفاء المعطيات" : "عرض كل المعطيات"}
            onClick={() => setMobileOpen((open) => !open)}
            className="-m-1 inline-flex min-h-11 touch-manipulation items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
          >
            {mobileOpen ? "إخفاء" : "عرض الكل"}
            <ChevronDownIcon
              className={cn(
                "size-4 motion-safe:transition-transform motion-safe:duration-150",
                mobileOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      <ol id={cluesListId} className="flex flex-col gap-2">
        {clues.map((clue, index) => {
          const isViolated = violatedSet.has(index);
          const alwaysVisibleOnMobile = index === 0 || isViolated;
          return (
            <li
              key={index}
              data-violated={isViolated || undefined}
              className={cn(
                "items-start gap-2 rounded-lg border px-3 py-2 text-sm leading-relaxed",
                collapsibleOnMobile && !mobileOpen && !alwaysVisibleOnMobile
                  ? "hidden lg:flex"
                  : "flex",
                isViolated
                  ? "border-destructive/50 bg-destructive/10 text-foreground"
                  : "border-border/70 bg-background/60 text-foreground",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums",
                  isViolated
                    ? "bg-destructive/15 text-destructive"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <bdi>{index + 1}</bdi>
              </span>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span>{clue.text}</span>
                {isViolated && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                    <TriangleAlertIcon
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    يتعارض مع اختياراتك الحالية
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
