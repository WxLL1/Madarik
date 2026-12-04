import { TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import type { LogicClue } from "@/lib/game/logic-grid";

interface LogicCluesListProps {
  readonly clues: readonly LogicClue[];
  readonly violatedIndices: readonly number[];
}

/**
 * Ordered list of MSA clues with live client-side violation indicators
 * (PRD §5.13). Contradicted clues combine destructive tint, border, icon,
 * and text status so hints never depend on color alone.
 */
export function LogicCluesList({ clues, violatedIndices }: LogicCluesListProps) {
  const violatedSet = new Set(violatedIndices);

  return (
    <section
      aria-label="معطيات اللغز"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold leading-snug">المعطيات</h2>
        {violatedSet.size > 0 ? (
          <Badge variant="destructive" className="gap-1 tabular-nums">
            <TriangleAlertIcon aria-hidden="true" />
            <bdi>{violatedSet.size}</bdi> تعارض
          </Badge>
        ) : (
          <Badge variant="secondary" className="tabular-nums">
            <bdi>{clues.length}</bdi> معطيات
          </Badge>
        )}
      </div>

      <ol className="flex flex-col gap-2">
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
