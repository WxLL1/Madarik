"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2Icon, XIcon } from "lucide-react";
import { usePathname } from "next/navigation";

import { ArabicCount } from "@/components/arabic-count";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { invalidateGameLeaderboards } from "@/lib/leaderboards/invalidate-leaderboards";
import { getArabicGameTitle, type GameKey } from "@/lib/progression/daily-challenges";
import {
  BLITZ_STATE_QUERY_KEY,
  DAILY_STATE_QUERY_KEY,
  LOGIC_NEXT_QUERY_KEY,
  ME_QUERY_KEY,
  NBACK_STATE_QUERY_KEY,
  SUDOKU_NEXT_QUERY_KEY,
} from "@/lib/query-keys";

const PENDING_CLAIM_KEY = "madarik:v1:pending-guest-claim";
const SKIP_PATH_PREFIXES = ["/signin", "/signup", "/complete-profile", "/offline"];

interface ClaimBannerState {
  readonly game: GameKey;
  readonly xpAwarded: number;
  readonly totalXp: number;
  readonly streakCurrent: number;
  readonly challengeCredited: boolean;
}

function hasPendingClaimKey(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.sessionStorage.getItem(PENDING_CLAIM_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Automatically converts a pending guest run (stored strictly in
 * `window.sessionStorage` across OAuth sign-in) via `POST /api/games/claim-guest-run`
 * once the user lands authenticated outside auth screens. Keeps zero static Zod
 * imports until an actual pending claim is present in sessionStorage.
 */
export function GuestRunAutoClaimer() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isPending } = useMadarikSession();
  const [banner, setBanner] = useState<ClaimBannerState | null>(null);
  const claimingKeyRef = useRef<string | null>(null);

  const onAuthOrOfflineRoute = SKIP_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  useEffect(() => {
    if (isPending || user === null || onAuthOrOfflineRoute || !hasPendingClaimKey()) {
      return;
    }

    let cancelled = false;

    void (async () => {
      const [
        { clearPendingGuestClaim, readPendingGuestClaim },
        { postGameJson, GamePostError },
        { claimGuestRunResponseSchema },
        { toast },
      ] = await Promise.all([
        import("@/lib/guest-claim/pending-guest-claim"),
        import("@/lib/api/game-post"),
        import("@/lib/api/guest-claim-schemas"),
        import("sonner"),
      ]);

      if (cancelled) {
        return;
      }

      const pending = readPendingGuestClaim();
      if (pending.status === "none") {
        return;
      }
      if (pending.status === "expired") {
        toast.info("انتهت مهلة حفظ الجولة (15 دقيقة). يمكنك لعب جولة جديدة.");
        return;
      }

      const dedupeKey = `${user.id}:${pending.claim.game}:${pending.claim.createdAtMs}`;
      if (claimingKeyRef.current === dedupeKey) {
        return;
      }
      claimingKeyRef.current = dedupeKey;

      const body =
        pending.claim.proof.kind === "claim_token"
          ? {
              claim_token: pending.claim.proof.claim_token,
              game: pending.claim.game,
            }
          : pending.claim.proof.kind === "speed_blitz"
            ? {
                game: "speed_blitz" as const,
                guest_token: pending.claim.proof.guest_token,
              }
            : {
                game: "sudoku" as const,
                challenge_token: pending.claim.proof.challenge_token,
                solution: pending.claim.proof.solution,
              };

      try {
        const result = await postGameJson(
          "/api/games/claim-guest-run",
          body,
          claimGuestRunResponseSchema,
        );

        clearPendingGuestClaim();

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] }),
          queryClient.invalidateQueries({ queryKey: [DAILY_STATE_QUERY_KEY] }),
          queryClient.invalidateQueries({ queryKey: [SUDOKU_NEXT_QUERY_KEY] }),
          queryClient.invalidateQueries({ queryKey: [LOGIC_NEXT_QUERY_KEY] }),
          queryClient.invalidateQueries({ queryKey: [NBACK_STATE_QUERY_KEY] }),
          queryClient.invalidateQueries({ queryKey: [BLITZ_STATE_QUERY_KEY] }),
        ]);
        invalidateGameLeaderboards(queryClient, {
          includeSpeedBlitz: result.game === "speed_blitz",
        });

        if (cancelled) {
          return;
        }

        const gameLabel = getArabicGameTitle(result.game);
        toast.success(
          result.summary.xp_awarded > 0
            ? `تم حفظ جولة ${gameLabel}: +${result.summary.xp_awarded} نقطة خبرة!`
            : `تم حفظ جولة ${gameLabel} في حسابك!`,
        );

        setBanner({
          game: result.game,
          xpAwarded: result.summary.xp_awarded,
          totalXp: result.summary.total_xp,
          streakCurrent: result.summary.streak.current,
          challengeCredited: result.summary.challenge_credited,
        });
      } catch (error) {
        if (error instanceof GamePostError) {
          if (error.code === "CLAIM_EXPIRED") {
            clearPendingGuestClaim();
            toast.info(error.message);
            return;
          }
          if (
            error.code === "CLAIM_ALREADY_USED" ||
            error.code === "DAILY_RESULT_EXISTS" ||
            error.code === "SUDOKU_ALREADY_SUBMITTED" ||
            error.code === "INVALID_PAYLOAD" ||
            error.code === "SOLUTION_MISMATCH" ||
            error.code === "DAILY_RUN_LIMIT"
          ) {
            clearPendingGuestClaim();
            toast.info(error.message);
            return;
          }
        }
        // Leave pending claim intact on transient 5xx/network errors so reload retries.
        claimingKeyRef.current = null;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPending, onAuthOrOfflineRoute, pathname, queryClient, user]);

  if (banner === null) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-3">
      <Alert className="border-primary/30 bg-primary/5">
        <CheckCircle2Icon className="text-primary" aria-hidden="true" />
        <div className="flex flex-1 items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <AlertTitle>تم حفظ نتيجتك في {getArabicGameTitle(banner.game)}!</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
              <span>
                نقاط مكتسبة:{" "}
                <bdi className="font-semibold text-foreground tabular-nums">
                  +{banner.xpAwarded}
                </bdi>{" "}
                نقطة خبرة
              </span>
              {banner.streakCurrent > 0 && (
                <span>
                  السلسلة الحالية:{" "}
                  <span className="font-semibold text-foreground">
                    <ArabicCount count={banner.streakCurrent} unit="day" />
                  </span>
                </span>
              )}
              {banner.challengeCredited && (
                <span className="font-medium text-primary">واكتمل تحدّي اليوم!</span>
              )}
            </AlertDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 shrink-0"
            aria-label="إغلاق إشعار حفظ النتيجة"
            onClick={() => setBanner(null)}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </Alert>
    </div>
  );
}
