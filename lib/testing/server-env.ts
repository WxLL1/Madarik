import { vi } from "vitest";

/**
 * A valid server-env fixture for tests. Every required variable is present
 * with a well-formed dummy value; tests stub it before importing the module
 * under test and clear it with `vi.unstubAllEnvs()` afterwards.
 */
export const VALID_SERVER_ENV = {
  SUPABASE_URL: "https://db.madarik.supabase.co",
  SUPABASE_ANON_KEY: "a".repeat(24),
  SUPABASE_SERVICE_ROLE_KEY: "b".repeat(24),
  MADARIK_LAUNCH_DATE: "2026-01-01",
  AUTH_DATABASE_URL: "postgresql://postgres:secret@localhost:5432/postgres",
  BETTER_AUTH_SECRET: "unit-test-signing-secret-0123456789abcdef",
} as const;

/** Stubs every required server-env variable from the fixture into the env. */
export function stubValidServerEnv(): void {
  for (const [key, value] of Object.entries(VALID_SERVER_ENV)) {
    vi.stubEnv(key, value);
  }
}
