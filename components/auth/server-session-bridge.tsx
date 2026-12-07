import { connection } from "next/server";

import { getCachedRequestMeSummary } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ClientSessionHydrator } from "./client-session-hydrator";

/**
 * Streams the minimal client user (`{ id, name }`) and, when signed in, the
 * user's single-RPC `/api/me` summary inside a root `<Suspense>` boundary
 * without blocking the static shell or serializing Better Auth session tokens.
 */
export async function ServerSessionBridge() {
  await connection();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  const user = toClientSessionUser(session?.user);
  if (user === null) {
    return <ClientSessionHydrator user={null} me={null} />;
  }

  const today = getRiyadhToday(new Date());
  const me = await getCachedRequestMeSummary(user.id, today);

  return <ClientSessionHydrator user={user} me={me} />;
}
