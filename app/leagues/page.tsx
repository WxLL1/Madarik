import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";

import { LeaguesScreen } from "@/components/leagues/leagues-screen";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/lib/auth-session";
import { publicEnv } from "@/lib/env";
import { listLeaguesResponseSchema, type LeagueSummary } from "@/lib/leagues/leagues";
import { buildPageMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const metadata: Metadata = buildPageMetadata({
  title: "الأندية الخاصة",
  description:
    "أنشئ ناديًا خاصًا مع الأصدقاء والعائلة وتنافسوا أسبوعيًا في التحدّي السريع ولغز اليوم.",
  path: "/leagues",
  robots: NOINDEX_ROBOTS,
  includeCanonical: false,
});

function LeaguesLoadingFallback() {
  return (
    <div
      aria-busy="true"
      className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10"
    >
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
      <p className="sr-only">جارٍ تحميل الأندية الخاصة…</p>
    </div>
  );
}

async function LeaguesPageContent({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();

  const [session, params] = await Promise.all([getSession(), searchParams]);
  const rawJoin = Array.isArray(params.join) ? params.join[0] : params.join;
  const initialJoinCode =
    typeof rawJoin === "string" && rawJoin.trim().length > 0 ? rawJoin.trim() : null;

  let initialLeagues: readonly LeagueSummary[] = [];
  if (session !== null) {
    try {
      const client = createSupabaseServiceRoleClient();
      const { data } = await client.rpc("get_user_leagues", {
        p_user_id: session.user.id,
      });
      const parsed = listLeaguesResponseSchema.safeParse({ leagues: data });
      if (parsed.success) {
        initialLeagues = parsed.data.leagues;
      }
    } catch {
      initialLeagues = [];
    }
  }

  return (
    <LeaguesScreen
      signedIn={session !== null}
      initialLeagues={initialLeagues}
      initialJoinCode={initialJoinCode}
      siteUrl={publicEnv.NEXT_PUBLIC_SITE_URL}
    />
  );
}

export default function LeaguesPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<LeaguesLoadingFallback />}>
      <LeaguesPageContent searchParams={searchParams} />
    </Suspense>
  );
}
