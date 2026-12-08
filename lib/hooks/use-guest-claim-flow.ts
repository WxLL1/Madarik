"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { useRouter } from "next/navigation";

import { postGameJson } from "@/lib/api/game-post";
import {
  guestSessionStartResponseSchema,
  prepareGuestClaimResponseSchema,
  type GuestProofSubmission,
  type GuestSessionStartInput,
} from "@/lib/api/guest-claim-schemas";
import {
  createPendingGuestClaim,
  savePendingGuestClaim,
  type PendingGuestClaimProof,
} from "@/lib/guest-claim/pending-guest-claim";
import type { GameKey } from "@/lib/progression/daily-challenges";

/**
 * Fires `POST /api/games/guest/session` silently for guest starts and never
 * interrupts or delays guest play if offline or rate-limited.
 */
export async function requestGuestStartToken(
  input: GuestSessionStartInput,
): Promise<string | null> {
  try {
    const response = await postGameJson(
      "/api/games/guest/session",
      input,
      guestSessionStartResponseSchema,
    );
    return response.guest_start_token;
  } catch {
    return null;
  }
}

export interface UseGuestPreparedClaimOptions {
  readonly enabled: boolean;
  readonly game: GameKey;
  readonly claimKey: string;
  readonly signInHref: string;
  readonly buildSubmission: () => GuestProofSubmission | null;
  readonly buildDirectFallbackProof?: () => PendingGuestClaimProof | null;
}

/**
 * Prepares an opaque 15-minute `claim_token` in the background as soon as a
 * guest completes a run, and commits it synchronously to `window.sessionStorage`
 * when clicking "تسجيل الدخول" (with optional instant fallback for Speed Blitz
 * / Sudoku or brief flush if clicked while in flight).
 */
export function useGuestPreparedClaim({
  enabled,
  game,
  claimKey,
  signInHref,
  buildSubmission,
  buildDirectFallbackProof,
}: UseGuestPreparedClaimOptions) {
  const router = useRouter();
  const [prepared, setPrepared] = useState<{
    readonly claimKey: string;
    readonly claimToken: string;
    readonly expiresAtMs: number;
  } | null>(null);
  const [preparingKey, setPreparingKey] = useState<string | null>(null);
  const inFlightRef = useRef<{
    readonly key: string;
    readonly promise: Promise<{ claimToken: string; expiresAtMs: number } | null>;
  } | null>(null);
  const buildSubmissionRef = useRef(buildSubmission);

  useEffect(() => {
    buildSubmissionRef.current = buildSubmission;
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const submission = buildSubmissionRef.current();
    if (submission === null) {
      return;
    }

    let cancelled = false;
    setPreparingKey(claimKey);
    const promise = postGameJson(
      "/api/games/guest/prepare-claim",
      submission,
      prepareGuestClaimResponseSchema,
    )
      .then((res) => ({
        claimToken: res.claim_token,
        expiresAtMs: res.expires_at_ms,
      }))
      .catch(() => null);

    inFlightRef.current = { key: claimKey, promise };

    void promise.then((result) => {
      if (cancelled) {
        return;
      }
      setPreparingKey((current) => (current === claimKey ? null : current));
      if (result !== null) {
        setPrepared({
          claimKey,
          claimToken: result.claimToken,
          expiresAtMs: result.expiresAtMs,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, claimKey]);

  const activePrepared =
    prepared !== null && prepared.claimKey === claimKey ? prepared : null;

  const handleSignInClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (activePrepared !== null) {
        savePendingGuestClaim(
          createPendingGuestClaim({
            game,
            proof: { kind: "claim_token", claim_token: activePrepared.claimToken },
            expiresAtMs: activePrepared.expiresAtMs,
          }),
        );
        return;
      }

      const fallbackProof = buildDirectFallbackProof?.() ?? null;
      if (fallbackProof !== null) {
        savePendingGuestClaim(
          createPendingGuestClaim({
            game,
            proof: fallbackProof,
          }),
        );
        return;
      }

      const currentInFlight = inFlightRef.current;
      if (currentInFlight !== null && currentInFlight.key === claimKey) {
        event.preventDefault();
        void currentInFlight.promise.then((result) => {
          if (result !== null) {
            savePendingGuestClaim(
              createPendingGuestClaim({
                game,
                proof: { kind: "claim_token", claim_token: result.claimToken },
                expiresAtMs: result.expiresAtMs,
              }),
            );
          }
          router.push(signInHref);
        });
      }
    },
    [activePrepared, buildDirectFallbackProof, claimKey, game, router, signInHref],
  );

  const canClaim =
    activePrepared !== null ||
    preparingKey === claimKey ||
    (buildDirectFallbackProof?.() ?? null) !== null;

  return {
    canClaim,
    handleSignInClick,
  };
}
