import { describe, expect, expectTypeOf, it } from "vitest";

import {
  MADARIK_STATE_VERSION,
  createInitialMadarikState,
  madarikStateSchema,
  type MadarikPersistedState,
} from "./schema";

const TEST_ANON_ID = "123e4567-e89b-42d3-a456-426614174000";

function createValidState(): MadarikPersistedState {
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

describe("madarikStateSchema", () => {
  it("accepts the complete PRD persisted-state shape", () => {
    const state = createValidState();

    expect(madarikStateSchema.parse(state)).toEqual(state);
    expectTypeOf(state.v).toEqualTypeOf<1>();
  });

  it("creates a valid zeroed initial state", () => {
    expect(createInitialMadarikState(TEST_ANON_ID)).toEqual({
      v: MADARIK_STATE_VERSION,
      anonId: TEST_ANON_ID,
      streak: { current: 0, best: 0, lastDate: null },
      daily: {},
      matrix: { bestLevel: 0, plays: 0 },
    });
  });

  it.each([
    { label: "an incompatible schema version", state: { ...createValidState(), v: 2 } },
    {
      label: "an invalid anonymous ID",
      state: { ...createValidState(), anonId: "local" },
    },
    {
      label: "an impossible streak date",
      state: {
        ...createValidState(),
        streak: { current: 2, best: 4, lastDate: "2026-02-30" },
      },
    },
    {
      label: "best below current streak",
      state: {
        ...createValidState(),
        streak: { current: 5, best: 4, lastDate: "2026-11-21" },
      },
    },
    {
      label: "an invalid daily record key",
      state: {
        ...createValidState(),
        daily: { "22/11/2026": createValidState().daily["2026-11-22"] },
      },
    },
    {
      label: "an unknown daily status",
      state: {
        ...createValidState(),
        daily: {
          "2026-11-22": {
            ...createValidState().daily["2026-11-22"]!,
            status: "paused",
          },
        },
      },
    },
    {
      label: "an invalid guess difficulty",
      state: {
        ...createValidState(),
        daily: {
          "2026-11-22": {
            ...createValidState().daily["2026-11-22"]!,
            guesses: [[1, 2, 3, 5]],
          },
        },
      },
    },
    {
      label: "too many mistakes",
      state: {
        ...createValidState(),
        daily: {
          "2026-11-22": { ...createValidState().daily["2026-11-22"]!, mistakes: 5 },
        },
      },
    },
    {
      label: "non-finite elapsed time",
      state: {
        ...createValidState(),
        daily: {
          "2026-11-22": {
            ...createValidState().daily["2026-11-22"]!,
            timeMs: Number.POSITIVE_INFINITY,
          },
        },
      },
    },
    {
      label: "negative matrix plays",
      state: { ...createValidState(), matrix: { bestLevel: 7, plays: -1 } },
    },
    {
      label: "unknown root properties",
      state: { ...createValidState(), hydrated: true },
    },
  ])("rejects $label", ({ state }) => {
    expect(madarikStateSchema.safeParse(state).success).toBe(false);
  });
});
