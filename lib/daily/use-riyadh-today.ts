"use client";

import { useSyncExternalStore } from "react";

import { getRiyadhToday } from "@/lib/game/riyadh-date";

/* No real subscription: the Riyadh date is stable for the whole session, so
 * the client snapshot never changes after hydration and nothing re-fires. */
const subscribeToClock = () => () => undefined;
const readNoDate = () => null;

/**
 * Reading the clock in render would bake a stale day into the prerendered HTML
 * (Next blocks unstable values in prerender), so the Riyadh date is a
 * client-only snapshot: the server renders without one, the client reads it
 * after hydration. The session's day stays fixed; midnight rollover remains an
 * explicit prompt (M6.9), never a silent day switch.
 */
export function useRiyadhToday() {
  return useSyncExternalStore(
    subscribeToClock,
    () => getRiyadhToday(new Date()),
    readNoDate,
  );
}
