import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";

import { AccountMenu } from "@/components/auth/account-menu";
import { getCachedRequestMeSummary } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { createQueryClient } from "@/lib/query-client";
import { ME_QUERY_KEY } from "@/lib/query-keys";

/**
 * Streams the resolved header AccountMenu inside its own `<Suspense>` boundary
 * using the request-memoized session/me loaders so the site shell remains
 * static while SSR HTML delivers final guest CTAs or signed-in account trigger.
 */
export async function ServerAccountMenu() {
  await connection();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  const user = toClientSessionUser(session?.user);
  const queryClient = createQueryClient();
  if (user !== null) {
    const today = getRiyadhToday(new Date());
    const me = await getCachedRequestMeSummary(user.id, today);
    if (me !== null) {
      queryClient.setQueryData([ME_QUERY_KEY, user.id], me);
    }
  }

  return (
    <ServerSessionProvider user={user}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AccountMenu />
      </HydrationBoundary>
    </ServerSessionProvider>
  );
}
