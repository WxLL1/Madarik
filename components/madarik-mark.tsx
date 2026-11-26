import type { SVGProps } from "react";

import { cn } from "cn";

/**
 * مدارك brand mark — an orbit ring with the moon on its path.
 * Rotational, not directional: no RTL mirroring.
 */
export function MadarikMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-6 text-primary", className)}
      {...props}
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="12" cy="3.5" r="3.2" fill="currentColor" />
    </svg>
  );
}
