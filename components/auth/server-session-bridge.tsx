import { connection } from "next/server";

import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { ClientSessionHydrator } from "./client-session-hydrator";

/**
 * Server bridge resolved in app/layout.tsx inside a root `<Suspense>` boundary
 * so signed-in/guest session status seeds client navigation without duplicating
 * `MeResponse` Flight payloads across routes.
 */
export async function ServerSessionBridge() {
  await connection();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  return <ClientSessionHydrator user={toClientSessionUser(session?.user)} />;
}
