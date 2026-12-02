"use client";

import { useEffect } from "react";

import {
  markFirstVisitSent,
  readFirstVisitSentAnonId,
  shouldSendFirstVisit,
} from "@/lib/analytics/first-visit";
import { trackFirstVisit } from "@/lib/analytics/track-analytics-event";
import { useMadarikStore } from "@/lib/store/madarik-store";

/**
 * Fires first_visit once per anonymous id. Runs once per full page load,
 * after hydration: the anonId is final from the moment the store module is
 * created, because it is built synchronously from the persisted snapshot.
 * The sent marker doubles as the development StrictMode guard — the second
 * effect invocation reads the marker the first one wrote and stops there.
 */
export function FirstVisitTracker() {
  useEffect(() => {
    const send = () => {
      const anonId = useMadarikStore.getState().anonId;
      const sentAnonId = readFirstVisitSentAnonId();

      if (!shouldSendFirstVisit(sentAnonId, anonId)) {
        return;
      }

      trackFirstVisit();
      markFirstVisitSent(anonId);
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(send, { timeout: 3000 });
      return () => window.cancelIdleCallback(idleId);
    }

    const timer = window.setTimeout(send, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  return null;
}
