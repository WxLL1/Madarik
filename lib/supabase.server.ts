import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getServerEnv, type ServerEnv } from "@/lib/env.server";
import type { Database } from "@/lib/supabase/database.types";

const serverClientOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
} as const;

function createServiceRoleClient(env: ServerEnv): SupabaseClient<Database> {
  return createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    serverClientOptions,
  );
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
