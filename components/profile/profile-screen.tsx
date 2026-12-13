"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import type { SocialProvider } from "@/components/auth/social-buttons";
import { PerformanceDashboard } from "@/components/profile/performance-dashboard";
import { ProfileAccountLifecycle } from "@/components/profile/profile-account-lifecycle";
import { ProfileAchievementsSection } from "@/components/profile/profile-achievements-section";
import { ProfileDevicePreferences } from "@/components/profile/profile-device-preferences";
import { ProfileLoadingSkeleton } from "@/components/profile/profile-loading-skeleton";
import { ProfileGameBestsSection } from "@/components/profile/profile-games-section";
import {
  ProfileIdentityCard,
  type ProfileInitialUser,
} from "@/components/profile/profile-identity-card";
import { ProfileSummaryCards } from "@/components/profile/profile-summary-cards";
import { ImportOffer } from "@/components/progress-import/import-offer";
import { PushRemindersCard } from "@/components/push/push-reminders-card";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { trackDailyChallengeViewed } from "@/lib/analytics/track-analytics-event";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { resolveProfileIdentity } from "@/lib/home/profile-strip";
import { MeFetchError } from "@/lib/hooks/fetch-me";
import { useMe } from "@/lib/hooks/use-me";
import { useSignOut } from "@/lib/hooks/use-sign-out";
import { formatProfileDate, resolveProfilePageState } from "@/lib/profile/profile-view";

export type { ProfileInitialUser };

interface ProfileScreenProps {
  readonly initialUser: ProfileInitialUser;
  readonly availableProviders?: readonly SocialProvider[];
  readonly linkedProviders?: readonly SocialProvider[];
  readonly initialLifecycleError?: string | null;
}

/**
 * Full /profile page (P8.1; PRD §5.4, §5.7–5.10, §5.12–5.16):
 * server-backed rank + XP progress, current/best streak, today's Daily
 * Challenge, per-game bests across all games, pinned achievements grid,
 * one-time Phase 1 import offer, and error-safe sign-out.
 */
export function ProfileScreen({
  initialUser,
  availableProviders = [],
  linkedProviders = [],
  initialLifecycleError = null,
}: ProfileScreenProps) {
  const me = useMe();
  const riyadhToday = useRiyadhToday();
  const { signingOut, error: signOutError, signOut } = useSignOut();

  const meStatus = me.isPending ? "pending" : me.isError ? "error" : "success";
  const meErrorCode = me.error instanceof MeFetchError ? me.error.code : undefined;

  const state = resolveProfilePageState({
    sessionName: initialUser.name,
    meStatus,
    meData: me.data,
    meErrorCode,
  });

  const challengeViewKeyRef = useRef<string | null>(null);
  const trackedChallengeStatus =
    state.kind === "ready" ? state.dailyChallenge.status : null;
  useEffect(() => {
    if (trackedChallengeStatus === null || riyadhToday === null) {
      return;
    }
    const key = `${riyadhToday}:${trackedChallengeStatus}`;
    if (challengeViewKeyRef.current === key) {
      return;
    }
    challengeViewKeyRef.current = key;
    trackDailyChallengeViewed({
      surface: "profile",
      status: trackedChallengeStatus,
      signedIn: true,
      puzzleDate: riyadhToday,
    });
  }, [riyadhToday, trackedChallengeStatus]);

  const identity =
    state.kind === "ready"
      ? state.identity
      : resolveProfileIdentity(null, initialUser.name);
  const memberSinceText = formatProfileDate(initialUser.createdAtIso, "long");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10 sm:py-14">
      <ProfileIdentityCard
        initialUser={initialUser}
        identity={identity}
        memberSinceText={memberSinceText}
        rankName={state.kind === "ready" ? state.rank.name : null}
        currentDisplayName={me.data?.profile.displayName ?? null}
        showDisplayNameEditor={state.kind === "ready"}
        signingOut={signingOut}
        signOutError={signOutError}
        onSignOut={() => void signOut()}
      />

      <ImportOffer />

      {state.kind === "loading" ? (
        <ProfileLoadingSkeleton />
      ) : state.kind === "unauthorized" ? (
        <section aria-label="حالة الجلسة" className="flex flex-col gap-3">
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{state.message}</AlertTitle>
          </Alert>
          <Button asChild size="lg" className="h-11 min-w-36 self-start">
            <Link href="/signin?next=/profile">تسجيل الدخول</Link>
          </Button>
        </section>
      ) : state.kind === "error" ? (
        <section aria-label="تعذّر تحميل التقدّم" className="flex flex-col gap-3">
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{state.message}</AlertTitle>
          </Alert>
          {state.retryable && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 min-w-36 self-start"
              disabled={me.isFetching}
              onClick={() => void me.refetch()}
            >
              {me.isFetching ? (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              ) : (
                <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
              )}
              أعد المحاولة
            </Button>
          )}
        </section>
      ) : (
        <>
          <ProfileSummaryCards state={state} totalXpNumber={me.data?.xp.total ?? 0} />

          <ProfileGameBestsSection gameBests={state.gameBests} />

          {me.data !== undefined ? <PerformanceDashboard me={me.data} /> : null}

          <ProfileAchievementsSection achievements={state.achievements} />
        </>
      )}

      <ProfileDevicePreferences />

      <PushRemindersCard />

      <ProfileAccountLifecycle
        availableProviders={availableProviders}
        linkedProviders={linkedProviders}
        initialError={initialLifecycleError}
      />
    </div>
  );
}
