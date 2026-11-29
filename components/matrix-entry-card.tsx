"use client";

import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { Skeleton } from "@/components/ui/skeleton";
import { getMatrixProgress } from "@/lib/api/me";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";

/**
 * The home page's entry to the practice game (PRD §5.2): unlimited sessions,
 * with the server-recorded best level shown once it exists. The whole card is
 * the link target, so the smallest pointer lands well inside the 44px floor.
 * A signed-in user's numbers come from GET /api/me; a guest sees the pinned
 * sign-in prompt, since their result is saved nowhere.
 */
export function MatrixEntryCard() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const statsPending = sessionPending || (signedIn && me.data === undefined);
  const progress = signedIn ? getMatrixProgress(me.data) : undefined;

  return (
    <Link
      href="/matrix"
      className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="flex items-center gap-2">
        <span className="text-xl font-semibold leading-snug">ذاكرة المصفوفة</span>
        <ChevronRightIcon
          className="ms-auto size-4 shrink-0 text-muted-foreground rtl:-scale-x-100"
          aria-hidden="true"
        />
      </div>
      <p className="leading-relaxed text-muted-foreground">
        تدريب غير محدود: راقب البلاطات المضيئة، ثم أعد إنتاجها من ذاكرتك.
      </p>
      {statsPending ? (
        signedIn ? (
          <Skeleton className="h-5 w-40" aria-hidden="true" />
        ) : null
      ) : signedIn ? (
        progress !== undefined &&
        progress.plays > 0 && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            أفضل مستوى وصلتَ إليه:{" "}
            <bdi className="tabular-nums">{progress.bestLevel}</bdi>.
          </p>
        )
      ) : (
        <GuestSavePrompt />
      )}
    </Link>
  );
}
