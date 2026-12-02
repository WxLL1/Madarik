"use client";

import {
  createContext,
  createElement,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { getRiyadhToday, type CivilDate } from "@/lib/game/riyadh-date";

const RiyadhTodayContext = createContext<CivilDate | null>(null);

/**
 * Provides the server-resolved Riyadh civil date inside a `<Suspense>` boundary
 * so hydrated queries and SSR HTML agree without baking a date into the static shell.
 */
export function RiyadhTodayProvider({
  value,
  children,
}: {
  readonly value: CivilDate;
  readonly children: ReactNode;
}) {
  return createElement(RiyadhTodayContext.Provider, { value }, children);
}

/* No real subscription: the Riyadh date is stable for the whole session, so
 * the client snapshot never changes after hydration and nothing re-fires. */
const subscribeToClock = () => () => undefined;
const readNoDate = () => null;

/**
 * Reading the clock in render would bake a stale day into the prerendered HTML
 * (Next blocks unstable values in prerender), so the Riyadh date is either
 * provided by a streamed `<RiyadhTodayProvider>` or read as a client-only
 * snapshot after hydration.
 */
export function useRiyadhToday(): CivilDate | null {
  const serverToday = useContext(RiyadhTodayContext);
  const clientToday = useSyncExternalStore(
    subscribeToClock,
    () => getRiyadhToday(new Date()),
    () => serverToday ?? readNoDate(),
  );
  return serverToday ?? clientToday;
}
