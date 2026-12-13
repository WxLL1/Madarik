import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  postGameJson: vi.fn(),
  fetchMe: vi.fn(),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "light" }),
}));

vi.mock("@/lib/api/game-post", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/game-post")>();
  return {
    ...actual,
    postGameJson: mocks.postGameJson,
  };
});

vi.mock("@/lib/hooks/fetch-me", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/hooks/fetch-me")>();
  return {
    ...actual,
    fetchMe: mocks.fetchMe,
  };
});

import { Toaster } from "@/components/ui/sonner";
import { GamePostError } from "@/lib/api/game-post";
import { meResponseSchema } from "@/lib/api/me";
import {
  clearServerSessionHint,
  ServerSessionProvider,
  setServerSessionHint,
} from "@/lib/hooks/server-session-hint";
import {
  IMPORT_DEVICE_MARKER_KEY,
  LEGACY_STAGING_KEY,
} from "@/lib/progress-import/import-keys";
import { ME_QUERY_KEY } from "@/lib/query-keys";
import { renderWithQueryClient } from "@/lib/testing/react-test-utils";
import { ImportOffer } from "./import-offer";

const EMPTY_SERVER_ME = meResponseSchema.parse({
  profile: { displayName: "لاعب", timezone: "Asia/Riyadh" },
  xp: { total: 0, today: 0, day: "2026-12-09" },
  rank: {
    level: 1,
    name: "مبتدئ",
    threshold: 0,
    next: { level: 2, name: "متدرّب", threshold: 300 },
    xpToNext: 300,
  },
  streak: { current: 0, best: 0, lastDay: null, freezesAvailable: 0 },
  progress: [],
  achievements: [],
  dailyChallenge: {
    date: "2026-12-09",
    game: "sudoku",
    kind: "any_solve",
    threshold: null,
    choices: [{ game: "sudoku", kind: "any_solve", threshold: null }],
    status: "pending",
  },
});

const LEGACY_PHASE1_SNAPSHOT = {
  v: 1,
  anonId: "11111111-1111-4111-8111-111111111111",
  streak: { current: 2, best: 5, lastDate: "2026-12-08" },
  daily: {},
  matrix: { bestLevel: 4, plays: 2 },
};

describe("ImportOffer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
    clearServerSessionHint();
    window.localStorage.clear();
    mocks.postGameJson.mockReset();
    mocks.fetchMe.mockReset();
    mocks.fetchMe.mockResolvedValue(EMPTY_SERVER_ME);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing for guests even when Phase 1 data exists locally", () => {
    window.localStorage.setItem(
      LEGACY_STAGING_KEY,
      JSON.stringify(LEGACY_PHASE1_SNAPSHOT),
    );

    renderWithQueryClient(
      <ServerSessionProvider user={null}>
        <ImportOffer />
      </ServerSessionProvider>,
    );

    expect(screen.queryByText("تقدّم محفوظ على هذا الجهاز")).not.toBeInTheDocument();
  });

  it("imports local Phase 1 progress, invalidates me, sets marker, and delivers the Arabic toast", async () => {
    const user = userEvent.setup();
    const signedInUser = { id: "user-1", name: "نورة" };
    setServerSessionHint(signedInUser);
    window.localStorage.setItem(
      LEGACY_STAGING_KEY,
      JSON.stringify(LEGACY_PHASE1_SNAPSHOT),
    );
    mocks.postGameJson.mockResolvedValue({
      imported_days: 0,
      best_streak: 5,
      matrix_best_level: 4,
    });

    const { queryClient } = renderWithQueryClient(
      <ServerSessionProvider user={signedInUser}>
        <Toaster />
        <ImportOffer />
      </ServerSessionProvider>,
    );
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const importButton = await screen.findByRole(
      "button",
      {
        name: "استيراد التقدّم",
      },
      { timeout: 5000 },
    );
    await user.click(importButton);

    await waitFor(() => expect(mocks.postGameJson).toHaveBeenCalledTimes(1));
    expect(mocks.postGameJson.mock.calls[0]?.[0]).toBe("/api/import");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [ME_QUERY_KEY] });
    expect(window.localStorage.getItem(IMPORT_DEVICE_MARKER_KEY)).toBe("1");
    expect(window.localStorage.getItem(LEGACY_STAGING_KEY)).toBeNull();
    expect(
      await screen.findByText("تم استيراد تقدّمك إلى حسابك.", {}, { timeout: 5000 }),
    ).toBeInTheDocument();
  });

  it("keeps offer open with an Arabic alert on transient errors without setting the handled marker", async () => {
    const user = userEvent.setup();
    const signedInUser = { id: "user-1", name: "نورة" };
    setServerSessionHint(signedInUser);
    window.localStorage.setItem(
      LEGACY_STAGING_KEY,
      JSON.stringify(LEGACY_PHASE1_SNAPSHOT),
    );
    mocks.postGameJson.mockRejectedValue(
      new GamePostError("NETWORK_ERROR", "تعذّر الاتصال."),
    );

    renderWithQueryClient(
      <ServerSessionProvider user={signedInUser}>
        <ImportOffer />
      </ServerSessionProvider>,
    );

    const importButton = await screen.findByRole("button", {
      name: "استيراد التقدّم",
    });
    await user.click(importButton);

    expect(await screen.findByRole("alert")).toHaveTextContent("تعذّر الاتصال.");
    expect(window.localStorage.getItem(IMPORT_DEVICE_MARKER_KEY)).toBeNull();
  });

  it("marks device handled and dismisses on skip", async () => {
    const user = userEvent.setup();
    const signedInUser = { id: "user-1", name: "نورة" };
    setServerSessionHint(signedInUser);
    window.localStorage.setItem(
      LEGACY_STAGING_KEY,
      JSON.stringify(LEGACY_PHASE1_SNAPSHOT),
    );

    renderWithQueryClient(
      <ServerSessionProvider user={signedInUser}>
        <ImportOffer />
      </ServerSessionProvider>,
    );

    const skipButton = await screen.findByRole("button", { name: "تخطّي" });
    await user.click(skipButton);

    expect(window.localStorage.getItem(IMPORT_DEVICE_MARKER_KEY)).toBe("1");
    expect(screen.queryByText("تقدّم محفوظ على هذا الجهاز")).not.toBeInTheDocument();
  });
});
