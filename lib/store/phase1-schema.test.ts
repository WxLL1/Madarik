import { describe, expect, expectTypeOf, it } from "vitest";

import { phase1StateSchema, type Phase1State } from "./phase1-schema";

const TEST_ANON_ID = "123e4567-e89b-42d3-a456-426614174000";

function createValidPhase1State(): Phase1State {
  return {
    v: 1,
    anonId: TEST_ANON_ID,
    streak: { current: 2, best: 4, lastDate: "2026-11-21" },
    daily: {
      "2026-11-22": {
        status: "in_progress",
        guesses: [
          [1, 2, 3, 4],
          [2, 2, 2, 2],
        ],
        mistakes: 1,
        timeMs: 1_250.5,
      },
    },
    matrix: { bestLevel: 7, plays: 3 },
  };
}

describe("phase1StateSchema", () => {
  it("accepts the complete Phase 1 persisted-state shape", () => {
    const state = createValidPhase1State();

    expect(phase1StateSchema.parse(state)).toEqual(state);
    expectTypeOf(state.v).toEqualTypeOf<1>();
  });

  it.each([
    {
      label: "an incompatible schema version",
      state: { ...createValidPhase1State(), v: 2 },
    },
    {
      label: "an invalid anonymous ID",
      state: { ...createValidPhase1State(), anonId: "local" },
    },
    {
      label: "an impossible streak date",
      state: {
        ...createValidPhase1State(),
        streak: { current: 2, best: 4, lastDate: "2026-02-30" },
      },
    },
    {
      label: "best below current streak",
      state: {
        ...createValidPhase1State(),
        streak: { current: 5, best: 4, lastDate: "2026-11-21" },
      },
    },
    {
      label: "an invalid daily record key",
      state: {
        ...createValidPhase1State(),
        daily: { "22/11/2026": createValidPhase1State().daily["2026-11-22"] },
      },
    },
    {
      label: "an unknown daily status",
      state: {
        ...createValidPhase1State(),
        daily: {
          "2026-11-22": {
            ...createValidPhase1State().daily["2026-11-22"]!,
            status: "paused",
          },
        },
      },
    },
    {
      label: "an invalid guess difficulty",
      state: {
        ...createValidPhase1State(),
        daily: {
          "2026-11-22": {
            ...createValidPhase1State().daily["2026-11-22"]!,
            guesses: [[1, 2, 3, 5]],
          },
        },
      },
    },
    {
      label: "too many mistakes",
      state: {
        ...createValidPhase1State(),
        daily: {
          "2026-11-22": {
            ...createValidPhase1State().daily["2026-11-22"]!,
            mistakes: 5,
          },
        },
      },
    },
    {
      label: "non-finite elapsed time",
      state: {
        ...createValidPhase1State(),
        daily: {
          "2026-11-22": {
            ...createValidPhase1State().daily["2026-11-22"]!,
            timeMs: Number.POSITIVE_INFINITY,
          },
        },
      },
    },
    {
      label: "negative matrix plays",
      state: {
        ...createValidPhase1State(),
        matrix: { bestLevel: 7, plays: -1 },
      },
    },
    {
      label: "unknown root properties",
      state: { ...createValidPhase1State(), hydrated: true },
    },
  ])("rejects $label", ({ state }) => {
    expect(phase1StateSchema.safeParse(state).success).toBe(false);
  });
});
