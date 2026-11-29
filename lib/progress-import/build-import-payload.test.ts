import { describe, expect, it } from "vitest";

import { addCivilDays, getRiyadhToday } from "@/lib/game/riyadh-date";
import type { Phase1State } from "@/lib/store/phase1-schema";
import { buildProgressImportPayload } from "./build-import-payload";

const TODAY = getRiyadhToday(new Date());

function createPhase1State(overrides: Partial<Phase1State> = {}): Phase1State {
  return {
    v: 1,
    anonId: "123e4567-e89b-42d3-a456-426614174000",
    streak: { current: 0, best: 0, lastDate: null },
    daily: {},
    matrix: { bestLevel: 0, plays: 0 },
    ...overrides,
  };
}

describe("buildProgressImportPayload", () => {
  it("returns null when the device holds nothing importable", () => {
    expect(
      buildProgressImportPayload({ today: TODAY, snapshot: createPhase1State() }),
    ).toBeNull();
  });

  it("imports the best streak alone when it is the only progress", () => {
    expect(
      buildProgressImportPayload({
        today: TODAY,
        snapshot: createPhase1State({
          streak: { current: 3, best: 9, lastDate: addCivilDays(TODAY, -2) },
        }),
      }),
    ).toEqual({
      best_streak: 9,
      matrix: null,
      daily_records: [],
    });
  });

  it("imports the matrix best level and plays together", () => {
    expect(
      buildProgressImportPayload({
        today: TODAY,
        snapshot: createPhase1State({
          matrix: { bestLevel: 6, plays: 12 },
        }),
      }),
    ).toEqual({
      best_streak: 0,
      matrix: { best_level: 6, plays: 12 },
      daily_records: [],
    });
  });

  it("never imports a matrix row without a reached level", () => {
    expect(
      buildProgressImportPayload({
        today: TODAY,
        snapshot: createPhase1State({
          matrix: { bestLevel: 0, plays: 4 },
        }),
      }),
    ).toBeNull();
  });

  it("imports only finished daily records within the 90-day window", () => {
    const daily = {
      [TODAY]: {
        status: "won",
        guesses: [[1, 1, 1, 1]],
        mistakes: 0,
        timeMs: 65_000,
      },
      [addCivilDays(TODAY, -59)]: {
        status: "lost",
        guesses: [],
        mistakes: 4,
        timeMs: 30_000,
      },
      // 91 days back — outside the window.
      [addCivilDays(TODAY, -91)]: {
        status: "won",
        guesses: [],
        mistakes: 2,
        timeMs: 40_000,
      },
      // In progress — never history.
      [addCivilDays(TODAY, -1)]: {
        status: "in_progress",
        guesses: [],
        mistakes: 0,
        timeMs: 0,
      },
      // Future-dated — dropped, never imported.
      [addCivilDays(TODAY, 2)]: {
        status: "won",
        guesses: [],
        mistakes: 1,
        timeMs: 10_000,
      },
    } satisfies Phase1State["daily"];

    const request = buildProgressImportPayload({
      today: TODAY,
      snapshot: createPhase1State({ daily }),
    })!;

    expect(request.daily_records).toEqual([
      {
        platform_day: TODAY,
        outcome: "win",
        mistakes: 0,
        elapsed_ms: 65_000,
      },
      {
        platform_day: addCivilDays(TODAY, -59),
        outcome: "loss",
        mistakes: 4,
        elapsed_ms: 30_000,
      },
    ]);
  });

  it("caps the records at the 90 most recent days", () => {
    const daily: Phase1State["daily"] = {};
    // 120 consecutive finished days ending today (offset 0 = today).
    for (let offset = 0; offset <= 119; offset += 1) {
      daily[addCivilDays(TODAY, -offset)] = {
        status: "won",
        guesses: [],
        mistakes: 0,
        timeMs: 1_000,
      };
    }

    const request = buildProgressImportPayload({
      today: TODAY,
      snapshot: createPhase1State({ daily }),
    })!;

    expect(request.daily_records).toHaveLength(90);
    expect(request.daily_records[0]?.platform_day).toBe(TODAY);
    expect(request.daily_records[89]?.platform_day).toBe(addCivilDays(TODAY, -89));
    expect(
      request.daily_records.every(
        (record) => record.platform_day >= addCivilDays(TODAY, -89),
      ),
    ).toBe(true);
  });

  it("returns null when every daily record fell outside the window", () => {
    const daily = {
      [addCivilDays(TODAY, -200)]: {
        status: "won",
        guesses: [],
        mistakes: 0,
        timeMs: 1_000,
      },
    } satisfies Phase1State["daily"];

    expect(
      buildProgressImportPayload({
        today: TODAY,
        snapshot: createPhase1State({ daily }),
      }),
    ).toBeNull();
  });
});
