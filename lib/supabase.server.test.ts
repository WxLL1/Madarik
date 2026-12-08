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
  it("uses the service role with a timed fetch wrapper for privileged daily reads", async () => {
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
        global: {
          fetch: expect.any(Function),
        },
      },
    );
    expect(mocks.createClient).not.toHaveBeenCalledWith(
      environment.SUPABASE_URL,
      environment.SUPABASE_ANON_KEY,
      expect.anything(),
    );
  });

  it("attaches an AbortSignal timeout and preserves caller abort signals in global.fetch", async () => {
    const {
      createSupabaseServiceRoleClient: serviceClient,
      SUPABASE_FETCH_TIMEOUT_MS,
    } = await import("./supabase.server");
    serviceClient();

    const options = mocks.createClient.mock.calls[0]?.[2] as {
      global: { fetch: typeof fetch };
    };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");

    await options.global.fetch("https://example.supabase.co/rest/v1/puzzles");
    expect(timeoutSpy).toHaveBeenCalledWith(SUPABASE_FETCH_TIMEOUT_MS);
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://example.supabase.co/rest/v1/puzzles",
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      }),
    );

    const callerController = new AbortController();
    await options.global.fetch("https://example.supabase.co/rest/v1/puzzles", {
      signal: callerController.signal,
    });
    const combinedSignal = fetchSpy.mock.calls[1]?.[1]?.signal;
    expect(combinedSignal).toBeInstanceOf(AbortSignal);
    expect(combinedSignal?.aborted).toBe(false);
    callerController.abort();
    expect(combinedSignal?.aborted).toBe(true);

    fetchSpy.mockRestore();
    timeoutSpy.mockRestore();
  });

  it("uses the service role without browser session persistence for event writes", async () => {
    const { createSupabaseServiceRoleClient: serviceClient } =
      await import("./supabase.server");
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
        global: {
          fetch: expect.any(Function),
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
