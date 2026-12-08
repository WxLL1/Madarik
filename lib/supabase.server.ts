import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getServerEnv, type ServerEnv } from "@/lib/env.server";
import type { Database } from "@/lib/supabase/database.types";

export const SUPABASE_FETCH_TIMEOUT_MS = 8_000;

function fetchWithTimeout(
  input: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1],
): ReturnType<typeof fetch> {
  const timeoutSignal = AbortSignal.timeout(SUPABASE_FETCH_TIMEOUT_MS);
  const signal =
    init?.signal !== undefined && init.signal !== null
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;

  return fetch(input, { ...init, signal });
}

const serverClientOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
  global: {
    fetch: fetchWithTimeout,
  },
} as const;

let cachedServiceRoleClient:
  | {
      readonly url: string;
      readonly key: string;
      readonly client: SupabaseClient<Database>;
    }
  | undefined;

function createServiceRoleClient(env: ServerEnv): SupabaseClient<Database> {
  if (
    cachedServiceRoleClient !== undefined &&
    cachedServiceRoleClient.url === env.SUPABASE_URL &&
    cachedServiceRoleClient.key === env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return cachedServiceRoleClient.client;
  }

  const client = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    serverClientOptions,
  );
  cachedServiceRoleClient = {
    url: env.SUPABASE_URL,
    key: env.SUPABASE_SERVICE_ROLE_KEY,
    client,
  };
  return client;
}

/**
 * Creates the privileged read client used only by server route handlers.
 * Public anon access is intentionally denied by RLS and table privileges, so
 * the daily route must use the service-role key without exposing it to browsers.
 */
export function createSupabaseReadClient(): SupabaseClient<Database> {
  return createServiceRoleClient(getServerEnv());
}

/** Creates the privileged client reserved for server-side event writes. */
export function createSupabaseServiceRoleClient(): SupabaseClient<Database> {
  return createServiceRoleClient(getServerEnv());
}
