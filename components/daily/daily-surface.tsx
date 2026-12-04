import type * as React from "react";
import { cn } from "cn";

interface DailySurfaceProps extends React.ComponentProps<"section"> {
  readonly wide?: boolean;
}

/**
 * Shared /daily container: compact on phones (`max-w-md`) and expands cleanly on
 * desktop (`lg:max-w-5xl` when `wide`, `lg:max-w-xl` otherwise) so every stage
 * keeps a consistent desktop footprint without jumping width between stages.
 */
export function DailySurface({
  className,
  wide = false,
  ...props
}: DailySurfaceProps) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col gap-4 px-4 py-5 sm:gap-6 sm:py-8",
        wide
          ? "max-w-md justify-start lg:max-w-5xl"
          : "max-w-md justify-start sm:justify-center lg:max-w-xl",
        className,
      )}
      {...props}
    />
  );
}
