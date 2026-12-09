import type * as React from "react";
import { cn } from "cn";

/**
 * Shared /matrix container: compact on phones (`max-w-md`) and expands cleanly
 * on desktop (`lg:max-w-4xl` for two-column start layout, `lg:max-w-lg` for the
 * square board & result summary).
 */
export function MatrixSurface({
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-start gap-5 px-3 py-5 min-[360px]:px-4 sm:justify-center sm:gap-6 sm:py-8",
        wide ? "max-w-md lg:max-w-4xl" : "max-w-md lg:max-w-lg",
        className,
      )}
      {...props}
    />
  );
}
