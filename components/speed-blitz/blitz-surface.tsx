import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /speed-blitz container: compact on phones (`max-w-md`) and expands
 * cleanly on desktop (`lg:max-w-5xl` when `wide` for side-by-side leaderboard
 * layouts on start & result screens, `lg:max-w-xl` during the 90s run).
 */
export function BlitzSurface({
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-start gap-4 px-4 py-5 sm:justify-center sm:gap-5 sm:py-8",
        wide ? "max-w-md lg:max-w-5xl" : "max-w-md lg:max-w-xl",
        className,
      )}
      {...props}
    />
  );
}
