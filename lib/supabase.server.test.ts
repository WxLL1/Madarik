import { readFileSync } from "node:fs";

import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerEnv } from "@/lib/env.server";
import { VALID_SERVER_ENV } from "@/lib/testing/server-env";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getServerEnv: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/env.server", () => ({
  getServerEnv: mocks.getServerEnv,
}));

const environment: ServerEnv = { ...VALID_SERVER_ENV };

const client = {} as SupabaseClient<Database>;

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  mocks.getServerEnv.mockReturnValue(environment);
  mocks.createClient.mockReturnValue(client);
});

describe("Supabase server clients", () => {
  it("uses the service role for privileged daily reads", async () => {
    const { createSupabaseReadClient: readClient } = await import("./supabase.server");
    expect(readClient()).toBe(client);

    expect(mocks.createClient).toHaveBeenCalledWith(
      environment.SUPABASE_URL,
      environment.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      },
    );
    expect(mocks.createClient).not.toHaveBeenCalledWith(
      environment.SUPABASE_URL,
      environment.SUPABASE_ANON_KEY,
      expect.anything(),
    );
  });

  it("uses the service role without browser session persistence for event writes", async () => {
    const { createSupabaseServiceRoleClient: serviceClient } = await import(
      "./supabase.server"
    );
    expect(serviceClient()).toBe(client);

    expect(mocks.createClient).toHaveBeenCalledWith(
      environment.SUPABASE_URL,
      environment.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      },
    );
  });

  it("reuses the service-role client instance across calls with identical credentials", async () => {
    const {
      createSupabaseReadClient: readClient,
      createSupabaseServiceRoleClient: serviceClient,
    } = await import("./supabase.server");

    expect(readClient()).toBe(client);
    expect(serviceClient()).toBe(client);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
  });

  it("keeps the client factory behind the server-only build guard", () => {
    const source = readFileSync(
      new URL("./supabase.server.ts", import.meta.url),
      "utf8",
    );

    expect(source.startsWith('import "server-only";')).toBe(true);
  });
});
