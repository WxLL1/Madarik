import { describe, expect, it } from "vitest";

import type { MadarikPersistedState } from "@/lib/store/schema";
import { buildProgressImportPayload } from "./build-import-payload";

const TODAY = "2026-11-29";

function createLocalState(
  overrides: Partial<Pick<MadarikPersistedState, "streak" | "daily" | "matrix">> = {},
): Pick<MadarikPersistedState, "streak" | "daily" | "matrix"> {
  return {
    streak: { current: 0, best: 0, lastDate: null },
    daily: {},
    matrix: { bestLevel: 0, plays: 0 },
    ...overrides,
  };
}

describe("buildProgressImportPayload", () => {
  it("returns null when the device holds nothing importable", () => {
    expect(
      buildProgressImportPayload({ today: TODAY, localState: createLocalState() }),
    ).toBeNull();
  });

  it("imports the best streak alone when it is the only progress", () => {
    expect(
      buildProgressImportPayload({
        today: TODAY,
        localState: createLocalState({
          streak: { current: 3, best: 9, lastDate: "2026-11-27" },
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
        localState: createLocalState({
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
        localState: createLocalState({
          matrix: { bestLevel: 0, plays: 4 },
        }),
      }),
    ).toBeNull();
  });

  it("imports only finished daily records within the 90-day window", () => {
    const daily = {
      "2026-11-29": {
        status: "won",
        guesses: [[1, 1, 1, 1]],
        mistakes: 0,
        timeMs: 65_000,
      },
      "2026-09-01": {
        status: "lost",
        guesses: [],
        mistakes: 4,
        timeMs: 30_000,
      },
      // 91 days back — outside the window.
      "2026-08-30": {
        status: "won",
        guesses: [],
        mistakes: 2,
        timeMs: 40_000,
      },
      // In progress — never history.
      "2026-11-28": {
        status: "in_progress",
        guesses: [],
        mistakes: 0,
        timeMs: 0,
      },
      // Future-dated — dropped, never imported.
      "2026-12-01": {
        status: "won",
        guesses: [],
        mistakes: 1,
        timeMs: 10_000,
      },
    } satisfies MadarikPersistedState["daily"];

    const request = buildProgressImportPayload({
      today: TODAY,
      localState: createLocalState({ daily }),
    })!;

    expect(request.daily_records).toEqual([
      {
        platform_day: "2026-11-29",
        outcome: "win",
        mistakes: 0,
        elapsed_ms: 65_000,
      },
      {
        platform_day: "2026-09-01",
        outcome: "loss",
        mistakes: 4,
        elapsed_ms: 30_000,
      },
    ]);
  });

  it("caps the records at the 90 most recent days", () => {
    const daily: MadarikPersistedState["daily"] = {};
    // 120 consecutive finished days ending today (offset 0 = today).
    for (let offset = 0; offset <= 119; offset += 1) {
      const date = new Date(`${TODAY}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - offset);
      const day = date.toISOString().slice(0, 10);
      daily[day] = {
        status: "won",
        guesses: [],
        mistakes: 0,
        timeMs: 1_000,
      };
    }

    const request = buildProgressImportPayload({
      today: TODAY,
      localState: createLocalState({ daily }),
    })!;

    expect(request.daily_records).toHaveLength(90);
    expect(request.daily_records[0]?.platform_day).toBe("2026-11-29");
    expect(request.daily_records[89]?.platform_day).toBe("2026-09-01");
    expect(
      request.daily_records.every((record) => record.platform_day >= "2026-09-01"),
    ).toBe(true);
  });

  it("returns null when every daily record fell outside the window", () => {
    const daily = {
      "2026-01-01": {
        status: "won",
        guesses: [],
        mistakes: 0,
        timeMs: 1_000,
      },
    } satisfies MadarikPersistedState["daily"];

    expect(
      buildProgressImportPayload({
        today: TODAY,
        localState: createLocalState({ daily }),
      }),
    ).toBeNull();
  });
});
