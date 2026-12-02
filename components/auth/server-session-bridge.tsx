import { connection } from "next/server";

import { fetchMeSummaryForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";
import { ClientSessionHydrator } from "./client-session-hydrator";

/**
 * Streams the current session (from Better Auth's HMAC cookie cache) and, when
 * signed in, the user's single-RPC `/api/me` summary inside a root `<Suspense>`
 * boundary without blocking the static shell.
 */
export async function ServerSessionBridge() {
  await connection();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  if (session === null) {
    return <ClientSessionHydrator session={null} me={null} />;
  }

  let me = null;
  try {
    const today = getRiyadhToday(new Date());
    me = await fetchMeSummaryForUser(
      createSupabaseServiceRoleClient(),
      session.user.id,
      today,
    );
  } catch {
    me = null;
  }

  return <ClientSessionHydrator session={session} me={me} />;
}
