"use client";

import { useState } from "react";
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
      {collapsibleOnMobile ? (
        <>
          <button
            type="button"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
            className="-m-1 flex min-h-11 touch-manipulation items-center justify-between gap-2 rounded-lg p-1 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
          >
            <span className="flex items-center gap-2">
              <h2 className="text-base font-semibold leading-snug">المعطيات</h2>
              {countBadge}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
              {mobileOpen ? "إخفاء" : "عرض"}
              <ChevronDownIcon
                className={cn(
                  "size-4 transition-transform duration-150",
                  mobileOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            </span>
          </button>

          <div className="hidden items-center justify-between gap-2 lg:flex">
            <h2 className="text-base font-semibold leading-snug">المعطيات</h2>
            {countBadge}
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold leading-snug">المعطيات</h2>
          {countBadge}
        </div>
      )}

      <ol
        className={cn(
          "flex-col gap-2",
          collapsibleOnMobile && !mobileOpen ? "hidden lg:flex" : "flex",
        )}
      >
        {clues.map((clue, index) => {
          const isViolated = violatedSet.has(index);
          return (
            <li
              key={index}
              data-violated={isViolated || undefined}
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm leading-relaxed",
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
