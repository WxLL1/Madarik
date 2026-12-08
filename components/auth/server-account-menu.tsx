import { connection } from "next/server";

import { AccountMenu, type AccountHeaderSummary } from "@/components/auth/account-menu";
import { getCachedRequestMeSummary } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";

/**
 * Streams the resolved header AccountMenu inside its own `<Suspense>` boundary
 * using only a lightweight displayName + XP hint instead of serializing a full
 * `MeResponse` into every route's RSC Flight payload.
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
  let initialSummary: AccountHeaderSummary | null = null;
  if (user !== null) {
    const today = getRiyadhToday(new Date());
    const me = await getCachedRequestMeSummary(user.id, today);
    if (me !== null) {
      initialSummary = {
        displayName: me.profile.displayName,
        totalXp: me.xp.total,
      };
    }
  }

  return (
    <ServerSessionProvider user={user}>
      <AccountMenu initialSummary={initialSummary} />
    </ServerSessionProvider>
  );
}
