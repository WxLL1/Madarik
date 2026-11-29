"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";

import { StreakGuestPrompt, StreakSummary } from "./streak-summary";

/**
 * The home page's streak element, driven by the session (PRD §5.4: displayed
 * from the server). A signed-in user reads the database through GET /api/me;
 * a guest sees the pinned sign-in prompt, since nothing is saved for them.
 * The skeleton holds the card's shape until the session and the profile have
 * both resolved, so the prerendered HTML and the first client render agree.
 */
export function StreakCard() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const me = useMe();

  if (sessionPending || (user !== null && me.data === undefined)) {
    /* The session or the profile is still resolving; a skeleton holds the
     * card's shape so the prerendered HTML and the first render agree. */
    return (
      <div className="rounded-lg border bg-card px-4 py-3">
        <Skeleton className="h-5 w-52" />
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="rounded-lg border bg-card px-4 py-3">
        <StreakGuestPrompt />
      </div>
    );
  }

  if (me.data === undefined) {
    /* The profile read failed (a rare server fault); stay honest with the
     * skeleton rather than fabricating a streak. */
    return (
      <div className="rounded-lg border bg-card px-4 py-3">
        <Skeleton className="h-5 w-52" />
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <StreakSummary
        streak={{
          current: me.data.streak.current,
          best: me.data.streak.best,
          lastDate: me.data.streak.lastDay,
        }}
      />
    </div>
  );
}
