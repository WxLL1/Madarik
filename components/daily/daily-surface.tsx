import type * as React from "react";
import { cn } from "cn";

interface DailySurfaceProps extends React.ComponentProps<"section"> {
  readonly wide?: boolean;
}

/**
 * Shared /daily container: stays compact (`max-w-md`) for standard stages and
 * expands cleanly (`max-w-3xl`) when the 2-column Logic Grid stage is active.
 */
export function DailySurface({
  className,
  wide = false,
  ...props
}: DailySurfaceProps) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-center gap-6 px-4 py-8",
        wide ? "max-w-3xl" : "max-w-md",
        className,
      )}
      {...props}
    />
  );
}
