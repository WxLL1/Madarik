import { describe, expect, it, vi } from "vitest";

import {
  trackDailyFinished,
  trackDailyStarted,
  trackFirstVisit,
  trackMatrixPlayed,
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
  it("posts first_visit with the store's anonymous id and no puzzle date", () => {
    const options = createOptions();

    trackFirstVisit(options);

    expectPosted(options, {
      anonId: ANON_ID,
      event: "first_visit",
      props: {},
    });
  });

  it("posts daily_started with the puzzle date", () => {
    const options = createOptions();

    trackDailyStarted(PUZZLE_DATE, options);

    expectPosted(options, {
      anonId: ANON_ID,
      event: "daily_started",
      props: {},
      puzzleDate: PUZZLE_DATE,
    });
  });

  it("posts daily_finished with the outcome and metrics", () => {
    const options = createOptions();

    trackDailyFinished(
      { puzzleDate: PUZZLE_DATE, result: "won", mistakes: 2, timeMs: 134_000 },
      options,
    );

    expectPosted(options, {
      anonId: ANON_ID,
      event: "daily_finished",
      props: { result: "won", mistakes: 2, timeMs: 134_000 },
      puzzleDate: PUZZLE_DATE,
    });
  });

  it("posts share_clicked with the puzzle date", () => {
    const options = createOptions();

    trackShareClicked(PUZZLE_DATE, options);

    expectPosted(options, {
      anonId: ANON_ID,
      event: "share_clicked",
      props: {},
      puzzleDate: PUZZLE_DATE,
    });
  });

  it("posts matrix_played with the reached level", () => {
    const options = createOptions();

    trackMatrixPlayed(7, options);

    expectPosted(options, {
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
      trackShareClicked(PUZZLE_DATE, {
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
});
