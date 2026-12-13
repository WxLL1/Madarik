import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchLeaderboard: vi.fn(),
  fetchLeaderboardMe: vi.fn(),
  useRiyadhToday: vi.fn(() => "2026-12-09"),
}));

vi.mock("@/lib/daily/use-riyadh-today", () => ({
  useRiyadhToday: mocks.useRiyadhToday,
}));

vi.mock("@/lib/hooks/fetch-leaderboard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/hooks/fetch-leaderboard")>();
  return {
    ...actual,
    fetchLeaderboard: mocks.fetchLeaderboard,
    fetchLeaderboardMe: mocks.fetchLeaderboardMe,
  };
});

import {
  leaderboardMeResponseSchema,
  leaderboardResponseSchema,
} from "@/lib/api/leaderboards";
import {
  clearServerSessionHint,
  ServerSessionProvider,
  setServerSessionHint,
} from "@/lib/hooks/server-session-hint";
import { renderWithQueryClient } from "@/lib/testing/react-test-utils";
import { LeaderboardPanel } from "./leaderboard-panel";

describe("LeaderboardPanel", () => {
  beforeEach(() => {
    clearServerSessionHint();
    mocks.fetchLeaderboard.mockReset();
    mocks.fetchLeaderboardMe.mockReset();
    mocks.useRiyadhToday.mockReturnValue("2026-12-09");
  });

  it("highlights only the exact selfRowIndex when multiple players share the same displayName", async () => {
    mocks.fetchLeaderboard.mockResolvedValue(
      leaderboardResponseSchema.parse({
        game: "xp",
        category: null,
        rows: [
          { displayName: "خالد", value: 1800, achievedAt: "2026-12-08T10:00:00Z" },
          { displayName: "سارة", value: 1500, achievedAt: "2026-12-08T11:00:00Z" },
          { displayName: "خالد", value: 1200, achievedAt: "2026-12-08T12:00:00Z" },
        ],
      }),
    );

    mocks.fetchLeaderboardMe.mockResolvedValue(
      leaderboardMeResponseSchema.parse({
        boards: {
          speed_blitz: {
            isInTop20: false,
            selfRowIndex: null,
            selfRank: null,
            selfValue: null,
            totalPlayers: 10,
            gapToTop20: null,
          },
          weekly_xp: {
            isInTop20: false,
            selfRowIndex: null,
            selfRank: null,
            selfValue: null,
            totalPlayers: 10,
            gapToTop20: null,
          },
          xp: {
            isInTop20: true,
            selfRowIndex: 2,
            selfRank: 3,
            selfValue: 1200,
            totalPlayers: 35,
            gapToTop20: null,
          },
        },
      }),
    );

    const signedInUser = { id: "user-self", name: "خالد" };
    setServerSessionHint(signedInUser);
    renderWithQueryClient(
      <ServerSessionProvider user={signedInUser}>
        <LeaderboardPanel game="xp" signedIn />
      </ServerSessionProvider>,
    );

    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(3);

    // Duplicate "خالد" at index 0 is NOT self; only index 2 receives "أنت" and highlight.
    expect(within(items[0]!).queryByText("أنت")).not.toBeInTheDocument();
    expect(items[0]).not.toHaveClass("bg-primary/10");

    expect(within(items[2]!).getByText("أنت")).toBeInTheDocument();
    expect(items[2]).toHaveClass("bg-primary/10");
  });

  it("renders personal rank strip below Top 20 when signed-in player is outside Top 20", async () => {
    mocks.fetchLeaderboard.mockResolvedValue(
      leaderboardResponseSchema.parse({
        game: "weekly_xp",
        category: null,
        rows: [{ displayName: "نورة", value: 500, achievedAt: "2026-12-08T10:00:00Z" }],
      }),
    );

    mocks.fetchLeaderboardMe.mockResolvedValue(
      leaderboardMeResponseSchema.parse({
        boards: {
          speed_blitz: {
            isInTop20: false,
            selfRowIndex: null,
            selfRank: null,
            selfValue: null,
            totalPlayers: 10,
            gapToTop20: null,
          },
          weekly_xp: {
            isInTop20: false,
            selfRowIndex: null,
            selfRank: 27,
            selfValue: 140,
            totalPlayers: 120,
            gapToTop20: 60,
          },
          xp: {
            isInTop20: false,
            selfRowIndex: null,
            selfRank: null,
            selfValue: null,
            totalPlayers: 10,
            gapToTop20: null,
          },
        },
      }),
    );

    const signedInUser = { id: "user-27", name: "فهد" };
    setServerSessionHint(signedInUser);
    renderWithQueryClient(
      <ServerSessionProvider user={signedInUser}>
        <LeaderboardPanel game="weekly_xp" signedIn />
      </ServerSessionProvider>,
    );

    expect(await screen.findByText("#27")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("60")).toBeInTheDocument();
    expect(screen.queryByText("أنت")).not.toBeInTheDocument();
  });

  it("shows guest sign-in CTA with preserved signInNext for guests when session settled", async () => {
    mocks.fetchLeaderboard.mockResolvedValue(
      leaderboardResponseSchema.parse({
        game: "speed_blitz",
        category: null,
        rows: [],
      }),
    );

    renderWithQueryClient(
      <LeaderboardPanel game="speed_blitz" signedIn={false} signInNext="/" />,
    );

    expect(await screen.findByText("لا نتائج بعد")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "تسجيل الدخول" })).toHaveAttribute(
      "href",
      "/signin?next=/",
    );
  });
});
