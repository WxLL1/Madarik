import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /logic-grid container: keeps a compact measure for error/empty/result
 * states and phones, expanding cleanly to `lg:max-w-5xl` on desktop when
 * playing so clues and association tables sit comfortably side-by-side.
 */
export function LogicSurface({
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col gap-4 px-4 py-5 sm:gap-5 sm:py-8",
        wide
          ? "max-w-md justify-start lg:max-w-5xl"
          : "max-w-md justify-start sm:justify-center lg:max-w-lg",
        className,
      )}
      {...props}
    />
  );
}
