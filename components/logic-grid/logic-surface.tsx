import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /logic-grid container: keeps the compact max-w-md measure for
 * loading/error/empty/result screens and phones, expanding cleanly to max-w-3xl
 * on desktop when playing so clues and association tables sit side-by-side.
 */
export function LogicSurface({
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-center gap-5 px-4 py-8",
        wide ? "max-w-md lg:max-w-3xl" : "max-w-md",
        className,
      )}
      {...props}
    />
  );
}
