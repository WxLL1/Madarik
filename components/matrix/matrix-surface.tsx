import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /matrix container: the game-surface measure from docs/design.md
 * (max-w-md with px-4 gutters), stretched between the app header and footer.
 */
export function MatrixSurface({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-8",
        className,
      )}
      {...props}
    />
  );
}
