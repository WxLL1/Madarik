import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}

  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
    safeRevalidateLeaderboard: vi.fn(),
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/api/public-cache", () => ({
  safeRevalidateLeaderboard: mocks.safeRevalidateLeaderboard,
}));

import { POST as updateProfile } from "@/app/api/profile/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

function makeRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/profile", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/profile", () => {
  beforeEach(() => {
    mocks.connection.mockResolvedValue(undefined);
    mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 for guests", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await updateProfile(makeRequest({ displayName: "عبد الله" }));
    expect(response.status).toBe(401);

    const parsed = gameErrorResponseSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    expect(parsed.data?.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects non-Arabic display names or invalid timezones with 400", async () => {
    const nonArabic = await updateProfile(makeRequest({ displayName: "Abdullah" }));
    expect(nonArabic.status).toBe(400);

    const badTz = await updateProfile(
      makeRequest({ displayName: "عبد الله", timezone: "Bad/Zone" }),
    );
    expect(badTz.status).toBe(400);
  });

  it("upserts display_name and timezone into profiles for the signed-in user", async () => {
    const client = useClient();
    const query = client.enqueue("profiles", {
      data: { display_name: "عبد الله", timezone: "Asia/Riyadh" },
      error: null,
    });

    const response = await updateProfile(
      makeRequest({ displayName: "  عبد الله  ", timezone: "Asia/Riyadh" }),
    );

    expect(response.status).toBe(200);
    expect(mocks.safeRevalidateLeaderboard).toHaveBeenCalledTimes(1);
    expect(await response.json()).toEqual({
      profile: {
        displayName: "عبد الله",
        timezone: "Asia/Riyadh",
      },
    });
    expect(query.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "user-1",
        display_name: "عبد الله",
        timezone: "Asia/Riyadh",
      }),
      { onConflict: "id" },
    );
  });

  it("returns 500 when the database upsert fails", async () => {
    const client = useClient();
    client.enqueue("profiles", {
      data: null,
      error: { message: "db error" },
    });

    const response = await updateProfile(makeRequest({ displayName: "عبد الله" }));
    expect(response.status).toBe(500);
  });
});
