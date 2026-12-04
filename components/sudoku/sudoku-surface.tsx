import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /sudoku container: compact on phones (`max-w-md`) and expands cleanly
 * on desktop (`lg:max-w-4xl` when `wide` for side-by-side board + keypad,
 * `lg:max-w-lg` for result/error states).
 */
export function SudokuSurface({
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-start gap-4 px-4 py-5 sm:justify-center sm:gap-5 sm:py-8",
        wide ? "max-w-md lg:max-w-4xl" : "max-w-md lg:max-w-lg",
        className,
      )}
      {...props}
    />
  );
}
