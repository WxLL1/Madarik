import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";

import { DuelScreen } from "@/components/challenges/duel-screen";
import { Skeleton } from "@/components/ui/skeleton";
import {
  loadFriendChallengeForPlayer,
  loadFriendChallengeMetadata,
} from "@/lib/api/friend-challenges-server";
import { getSession } from "@/lib/auth-session";
import {
  formatDuelBenchmarkSummary,
  FRIEND_CHALLENGE_GAME_LABELS,
} from "@/lib/game/friend-challenge";
import { buildPageMetadata } from "@/lib/seo";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

function DuelLoadingFallback() {
  return (
    <div
      aria-busy="true"
      className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10"
    >
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
      <p className="sr-only">جارٍ تحميل التحدّي…</p>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ readonly code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const normalizedCode = code.trim().toLowerCase();

  try {
    const client = createSupabaseServiceRoleClient();
    const loaded = await loadFriendChallengeMetadata({
      client,
      code: normalizedCode,
    });

    if (loaded.ok) {
      const gameLabel = FRIEND_CHALLENGE_GAME_LABELS[loaded.game];
      const summary = formatDuelBenchmarkSummary(
        loaded.game,
        loaded.creatorMetrics,
      );
      const title = `${loaded.creatorDisplayName} يتحداك في ${gameLabel}`;
      const description = `${summary}. العب اللغز نفسه وقارن نتيجتك مباشرة في مدارك.`;

      return {
        ...buildPageMetadata({
          title,
          description,
          path: `/c/${loaded.code}`,
        }),
        robots: { index: false, follow: false },
      };
    }
  } catch {
    // Fall back to generic duel metadata on transient errors.
  }

  return {
    ...buildPageMetadata({
      title: "تحدّي صديق",
      description: "العب اللغز نفسه وقارن نتيجتك مباشرة في مدارك.",
      path: `/c/${normalizedCode}`,
    }),
    robots: { index: false, follow: false },
  };
}

async function DuelPageContent({
  params,
}: {
  readonly params: Promise<{ readonly code: string }>;
}) {
  await connection();

  const { code } = await params;
  const session = await getSession();
  const userId = session?.user.id ?? null;
  const client = createSupabaseServiceRoleClient();

  const loaded = await loadFriendChallengeForPlayer({
    client,
    code,
    userId,
  });

  if (!loaded.ok) {
    return <DuelScreen initialChallenge={null} initialErrorCode={loaded.code} />;
  }

  return <DuelScreen initialChallenge={loaded.data} initialErrorCode={null} />;
}

export default function FriendChallengePage({
  params,
}: {
  readonly params: Promise<{ readonly code: string }>;
}) {
  return (
    <Suspense fallback={<DuelLoadingFallback />}>
      <DuelPageContent params={params} />
    </Suspense>
  );
}
