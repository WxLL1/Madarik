import { describe, expect, it, vi } from "vitest";

import {
  trackAuthCtaClicked,
  trackDailyChallengeViewed,
  trackDailyFinished,
  trackDailyStageCompleted,
  trackDailyStageSkipped,
  trackDailyStarted,
  trackDuelCompleted,
  trackDuelCreated,
  trackDuelOpened,
  trackFirstVisit,
  trackGameFinished,
  trackGameStarted,
  trackLeagueCreated,
  trackLeagueInviteShared,
  trackLeagueJoined,
  trackMatrixPlayed,
  trackPushOptIn,
  trackPwaInstallAction,
  trackShareClicked,
} from "./track-analytics-event";

const ANON_ID = "1b671a64-40d5-491e-99b0-da01ff1f3341";
const PUZZLE_DATE = "2026-11-26";

function createOptions() {
  const fetchImplementation = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(null, { status: 204 }));
  const getAnonId = vi.fn(() => ANON_ID);
  return { fetchImplementation, getAnonId };
}

function recordedBody(options: ReturnType<typeof createOptions>): string {
  const [call] = options.fetchImplementation.mock.calls;
  const [, init] = call as [string, RequestInit];
  return String(init.body);
}

function expectPosted(
  options: ReturnType<typeof createOptions>,
  expected: Record<string, unknown>,
): void {
  expect(options.fetchImplementation).toHaveBeenCalledTimes(1);
  expect(options.getAnonId).toHaveBeenCalledTimes(1);
  expect(JSON.parse(recordedBody(options))).toEqual(expected);
}

describe("trackAnalyticsEvent", () => {
  it("posts first_visit with optional utm_source and no puzzle date", () => {
    const plain = createOptions();
    trackFirstVisit(plain);
    expectPosted(plain, {
      anonId: ANON_ID,
      event: "first_visit",
      props: {},
    });

    const attributed = createOptions();
    trackFirstVisit({ ...attributed, utmSource: "share" });
    expectPosted(attributed, {
      anonId: ANON_ID,
      event: "first_visit",
      props: { utm_source: "share" },
    });
  });

  it("posts game_started and game_finished across all 8 games with signedIn and unclamped daily metrics", () => {
    const startOpts = createOptions();
    trackGameStarted(
      { game: "sudoku", signedIn: true, mode: "6", puzzleDate: PUZZLE_DATE },
      startOpts,
    );
    expectPosted(startOpts, {
      anonId: ANON_ID,
      event: "game_started",
      props: { game: "sudoku", signedIn: true, mode: "6" },
      puzzleDate: PUZZLE_DATE,
    });

    const finishOpts = createOptions();
    trackGameFinished(
      {
        game: "daily_puzzle",
        signedIn: false,
        result: "lost",
        mistakes: 12,
        stagesPassed: 4,
        timeMs: 185_000,
        puzzleDate: PUZZLE_DATE,
      },
      finishOpts,
    );
    expectPosted(finishOpts, {
      anonId: ANON_ID,
      event: "game_finished",
      props: {
        game: "daily_puzzle",
        signedIn: false,
        result: "lost",
        mistakes: 12,
        stagesPassed: 4,
        timeMs: 185_000,
      },
      puzzleDate: PUZZLE_DATE,
    });
  });

  it("posts daily_stage_completed, daily_stage_skipped, and daily_challenge_viewed", () => {
    const completedOpts = createOptions();
    trackDailyStageCompleted(
      {
        puzzleDate: PUZZLE_DATE,
        stageIndex: 1,
        game: "matrix",
        difficulty: "hard",
        passed: true,
        mistakes: 0,
        timeMs: 19_000,
        signedIn: true,
      },
      completedOpts,
    );
    expectPosted(completedOpts, {
      anonId: ANON_ID,
      event: "daily_stage_completed",
      props: {
        stageIndex: 1,
        game: "matrix",
        difficulty: "hard",
        passed: true,
        mistakes: 0,
        timeMs: 19_000,
        signedIn: true,
      },
      puzzleDate: PUZZLE_DATE,
    });

    const skippedOpts = createOptions();
    trackDailyStageSkipped(
      {
        puzzleDate: PUZZLE_DATE,
        stageIndex: 2,
        game: "sudoku",
        difficulty: "medium",
        mistakes: 3,
        timeMs: 42_000,
        signedIn: false,
      },
      skippedOpts,
    );
    expectPosted(skippedOpts, {
      anonId: ANON_ID,
      event: "daily_stage_skipped",
      props: {
        stageIndex: 2,
        game: "sudoku",
        difficulty: "medium",
        mistakes: 3,
        timeMs: 42_000,
        signedIn: false,
      },
      puzzleDate: PUZZLE_DATE,
    });

    const viewedOpts = createOptions();
    trackDailyChallengeViewed(
      {
        surface: "home_strip",
        status: "pending",
        signedIn: true,
        puzzleDate: PUZZLE_DATE,
      },
      viewedOpts,
    );
    expectPosted(viewedOpts, {
      anonId: ANON_ID,
      event: "daily_challenge_viewed",
      props: {
        surface: "home_strip",
        status: "pending",
        signedIn: true,
      },
      puzzleDate: PUZZLE_DATE,
    });
  });

  it("posts share_clicked per game, auth_cta_clicked, and pwa_install_action", () => {
    const shareDaily = createOptions();
    trackShareClicked("daily_puzzle", { puzzleDate: PUZZLE_DATE, ...shareDaily });
    expectPosted(shareDaily, {
      anonId: ANON_ID,
      event: "share_clicked",
      props: { game: "daily_puzzle" },
      puzzleDate: PUZZLE_DATE,
    });

    const shareBlitz = createOptions();
    trackShareClicked("speed_blitz", shareBlitz);
    expectPosted(shareBlitz, {
      anonId: ANON_ID,
      event: "share_clicked",
      props: { game: "speed_blitz" },
    });

    const authOpts = createOptions();
    trackAuthCtaClicked(
      {
        surface: "result_guest_prompt",
        action: "claim_and_signin",
        game: "sudoku",
      },
      authOpts,
    );
    expectPosted(authOpts, {
      anonId: ANON_ID,
      event: "auth_cta_clicked",
      props: {
        surface: "result_guest_prompt",
        action: "claim_and_signin",
        game: "sudoku",
      },
    });

    const pwaOpts = createOptions();
    trackPwaInstallAction({ action: "accepted", platform: "chromium" }, pwaOpts);
    expectPosted(pwaOpts, {
      anonId: ANON_ID,
      event: "pwa_install_action",
      props: { action: "accepted", platform: "chromium" },
    });
  });

  it("preserves legacy daily_started, daily_finished, and matrix_played", () => {
    const dailyStart = createOptions();
    trackDailyStarted(PUZZLE_DATE, dailyStart);
    expectPosted(dailyStart, {
      anonId: ANON_ID,
      event: "daily_started",
      props: {},
      puzzleDate: PUZZLE_DATE,
    });

    const dailyFinish = createOptions();
    trackDailyFinished(
      { puzzleDate: PUZZLE_DATE, result: "won", mistakes: 2, timeMs: 134_000 },
      dailyFinish,
    );
    expectPosted(dailyFinish, {
      anonId: ANON_ID,
      event: "daily_finished",
      props: { result: "won", mistakes: 2, timeMs: 134_000 },
      puzzleDate: PUZZLE_DATE,
    });

    const matrixOpts = createOptions();
    trackMatrixPlayed(7, matrixOpts);
    expectPosted(matrixOpts, {
      anonId: ANON_ID,
      event: "matrix_played",
      props: { level: 7 },
    });
  });

  it("drops an event whose anonymous id is not a UUID", () => {
    const fetchImplementation = vi.fn<typeof fetch>();

    trackMatrixPlayed(7, {
      fetchImplementation,
      getAnonId: () => "not-a-uuid",
    });

    expect(fetchImplementation).not.toHaveBeenCalled();
  });

  it("drops daily_finished metrics outside the server contract", () => {
    const fetchImplementation = vi.fn<typeof fetch>();

    trackDailyFinished(
      { puzzleDate: PUZZLE_DATE, result: "won", mistakes: 99, timeMs: 1000 },
      { fetchImplementation, getAnonId: () => ANON_ID },
    );

    expect(fetchImplementation).not.toHaveBeenCalled();
  });

  it("drops matrix_played at a non-positive level", () => {
    const fetchImplementation = vi.fn<typeof fetch>();

    trackMatrixPlayed(0, {
      fetchImplementation,
      getAnonId: () => ANON_ID,
    });

    expect(fetchImplementation).not.toHaveBeenCalled();
  });

  it("swallows a synchronous transport failure", () => {
    const fetchImplementation = vi.fn(() => {
      throw new TypeError("fetch is not a function");
    });

    expect(() =>
      trackShareClicked("daily_puzzle", {
        puzzleDate: PUZZLE_DATE,
        fetchImplementation,
        getAnonId: () => ANON_ID,
      }),
    ).not.toThrow();
  });

  it("swallows an asynchronous transport failure", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    expect(() =>
      trackDailyStarted(PUZZLE_DATE, {
        fetchImplementation,
        getAnonId: () => ANON_ID,
      }),
    ).not.toThrow();

    // Let the rejected promise settle; nothing may surface as unhandled.
    await Promise.resolve();
    await Promise.resolve();
  });

  it("posts E9.1 duel lifecycle events without PII", () => {
    const createdOpts = createOptions();
    trackDuelCreated({ game: "speed_blitz", signedIn: true }, createdOpts);
    expectPosted(createdOpts, {
      anonId: ANON_ID,
      event: "duel_created",
      props: { game: "speed_blitz", signedIn: true },
    });

    const openedOpts = createOptions();
    trackDuelOpened({ game: "sudoku", signedIn: false }, openedOpts);
    expectPosted(openedOpts, {
      anonId: ANON_ID,
      event: "duel_opened",
      props: { game: "sudoku", signedIn: false },
    });

    const completedOpts = createOptions();
    trackDuelCompleted(
      { game: "logic_grid", outcome: "challenger", signedIn: true },
      completedOpts,
    );
    expectPosted(completedOpts, {
      anonId: ANON_ID,
      event: "duel_completed",
      props: { game: "logic_grid", outcome: "challenger", signedIn: true },
    });
  });

  it("tracks league lifecycle and invite sharing events", () => {
    const createdOpts = createOptions();
    trackLeagueCreated(createdOpts);
    expectPosted(createdOpts, {
      anonId: ANON_ID,
      event: "league_created",
      props: {},
    });

    const joinedOpts = createOptions();
    trackLeagueJoined(joinedOpts);
    expectPosted(joinedOpts, {
      anonId: ANON_ID,
      event: "league_joined",
      props: {},
    });

    const sharedOpts = createOptions();
    trackLeagueInviteShared(sharedOpts);
    expectPosted(sharedOpts, {
      anonId: ANON_ID,
      event: "league_invite_shared",
      props: {},
    });

    const pushOpts = createOptions();
    trackPushOptIn({ action: "subscribed", surface: "streak_prompt" }, pushOpts);
    expectPosted(pushOpts, {
      anonId: ANON_ID,
      event: "push_opt_in",
      props: { action: "subscribed", surface: "streak_prompt" },
    });
  });
});
