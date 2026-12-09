"use client";

import { useEffect, useRef } from "react";

/**
 * Moves keyboard/screen-reader focus onto a stage or result heading (`tabIndex={-1}`)
 * when `enabled` is true, without stealing focus on initial page load.
 */
export function useFocusOnTransition<T extends HTMLElement = HTMLHeadingElement>(
  enabled: boolean,
  transitionKey?: string | number,
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    ref.current?.focus();
  }, [enabled, transitionKey]);

  return ref;
}
