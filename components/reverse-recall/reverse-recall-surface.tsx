import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /reverse-recall container: the game-surface measure from
 * docs/design.md (max-w-md with px-4 gutters), centered cleanly between header
 * and footer.
 */
export function ReverseRecallSurface({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-8",
        className,
      )}
      {...props}
    />
  );
}
