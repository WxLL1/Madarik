"use client";

import { useEffect, useRef, useState } from "react";

import type { GuestSessionStartInput } from "@/lib/api/guest-claim-schemas";
import { requestGuestStartToken } from "@/lib/hooks/use-guest-claim-flow";

interface UseGuestStartTokenOptions {
  /** Stable key identifying the active playable puzzle/session; null when idle. */
  readonly activeKey: string | null;
  readonly signedIn: boolean;
  readonly paused?: boolean;
  readonly buildRequest: () => GuestSessionStartInput | null;
  readonly onTrackStart?: () => void;
}

/**
 * Deduplicates `trackGameStarted` firing once per loaded puzzle key and
 * lazily fetches a guest start proof token for one-click post-game sign-in
 * claim without duplicating `useRef`/`useEffect` cancellation boilerplate.
 */
export function useGuestStartToken({
  activeKey,
  signedIn,
  paused = false,
  buildRequest,
  onTrackStart,
}: UseGuestStartTokenOptions): string | null {
  const [tokensByKey, setTokensByKey] = useState<Record<string, string>>({});
  const startedKeyRef = useRef<string | null>(null);
  const requestedKeysRef = useRef<Set<string>>(new Set());
  const buildRequestRef = useRef(buildRequest);
  const onTrackStartRef = useRef(onTrackStart);

  useEffect(() => {
    buildRequestRef.current = buildRequest;
    onTrackStartRef.current = onTrackStart;
  });

  useEffect(() => {
    if (paused || activeKey === null) {
      return;
    }

    if (startedKeyRef.current !== activeKey) {
      startedKeyRef.current = activeKey;
      onTrackStartRef.current?.();
    }

    if (signedIn || requestedKeysRef.current.has(activeKey)) {
      return;
    }

    const requestInput = buildRequestRef.current();
    if (requestInput === null) {
      return;
    }

    requestedKeysRef.current.add(activeKey);
    let cancelled = false;
    void requestGuestStartToken(requestInput).then((token) => {
      if (!cancelled && token !== null) {
        setTokensByKey((current) => ({ ...current, [activeKey]: token }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeKey, paused, signedIn]);

  return activeKey !== null ? (tokensByKey[activeKey] ?? null) : null;
}
