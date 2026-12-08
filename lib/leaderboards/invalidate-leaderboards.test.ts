import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
}));

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  revalidateTag: mocks.revalidateTag,
}));

import { safeRevalidateLeaderboard } from "@/lib/api/public-cache";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/query-keys";
import { invalidateGameLeaderboards } from "./invalidate-leaderboards";

describe("invalidateGameLeaderboards", () => {
  it("invalidates xp, weekly_xp, and personal rank without busting speed_blitz by default", () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    invalidateGameLeaderboards(queryClient);

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "xp"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "me"],
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "speed_blitz"],
    });
  });

  it("includes speed_blitz only when requested", () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    invalidateGameLeaderboards(queryClient, { includeSpeedBlitz: true });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "speed_blitz"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "xp"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"],
    });
  });
});

describe("safeRevalidateLeaderboard", () => {
  it("scopes cache-tag invalidation to specified games without touching global tag", () => {
    mocks.revalidateTag.mockClear();

    safeRevalidateLeaderboard(["xp", "weekly_xp"]);

    expect(mocks.revalidateTag).toHaveBeenCalledTimes(2);
    expect(mocks.revalidateTag).toHaveBeenCalledWith("leaderboard:xp", "max");
    expect(mocks.revalidateTag).toHaveBeenCalledWith("leaderboard:weekly_xp", "max");
    expect(mocks.revalidateTag).not.toHaveBeenCalledWith("leaderboard", "max");
    expect(mocks.revalidateTag).not.toHaveBeenCalledWith(
      "leaderboard:speed_blitz",
      "max",
    );
  });

  it("invalidates the global leaderboard tag when called with no arguments", () => {
    mocks.revalidateTag.mockClear();

    safeRevalidateLeaderboard();

    expect(mocks.revalidateTag).toHaveBeenCalledTimes(1);
    expect(mocks.revalidateTag).toHaveBeenCalledWith("leaderboard", "max");
  });
});
