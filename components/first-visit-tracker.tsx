"use client";

import { useEffect } from "react";

/**
 * Fires first_visit once per anonymous id. Runs once per full page load in an
 * idle callback after hydration and loads analytics/Zustand store modules only
 * then so static/initial bundles stay free of Zod.
 */
export function FirstVisitTracker() {
  useEffect(() => {
    let cancelled = false;

    const send = () => {
      void (async () => {
        const [
          {
            markFirstVisitSent,
            readFirstVisitSentAnonId,
            readFirstVisitUtmSource,
            shouldSendFirstVisit,
          },
          { trackFirstVisit },
          { useMadarikStore },
        ] = await Promise.all([
          import("@/lib/analytics/first-visit"),
          import("@/lib/analytics/track-analytics-event"),
          import("@/lib/store/madarik-store"),
        ]);

        if (cancelled) {
          return;
        }

        const anonId = useMadarikStore.getState().anonId;
        const sentAnonId = readFirstVisitSentAnonId();

        if (!shouldSendFirstVisit(sentAnonId, anonId)) {
          return;
        }

        const utmSource = readFirstVisitUtmSource(window.location.search);
        trackFirstVisit({ utmSource });
        markFirstVisitSent(anonId);
      })();
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(send, { timeout: 3000 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }

    const timer = window.setTimeout(send, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
