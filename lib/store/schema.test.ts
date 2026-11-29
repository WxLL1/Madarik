import { describe, expect, expectTypeOf, it } from "vitest";

import {
  MADARIK_STATE_VERSION,
  createInitialMadarikState,
  madarikStateSchema,
  type MadarikPersistedState,
} from "./schema";

const TEST_ANON_ID = "123e4567-e89b-42d3-a456-426614174000";

function createValidState(): MadarikPersistedState {
  return { v: 2, anonId: TEST_ANON_ID };
}

describe("madarikStateSchema (v2)", () => {
  it("persists the anonymous identity only (PRD §6)", () => {
    const state = createValidState();

    expect(madarikStateSchema.parse(state)).toEqual(state);
    expectTypeOf(state.v).toEqualTypeOf<2>();
  });

  it("creates a valid initial state", () => {
    expect(createInitialMadarikState(TEST_ANON_ID)).toEqual({
      v: MADARIK_STATE_VERSION,
      anonId: TEST_ANON_ID,
    });
  });

  it.each([
    { label: "an incompatible schema version", state: { ...createValidState(), v: 1 } },
    { label: "a future schema version", state: { ...createValidState(), v: 3 } },
    {
      label: "an invalid anonymous ID",
      state: { ...createValidState(), anonId: "local" },
    },
    { label: "a missing anonymous ID", state: { v: MADARIK_STATE_VERSION } },
    {
      label: "unknown root properties",
      state: { ...createValidState(), streak: { current: 1, best: 1, lastDate: null } },
    },
    {
      label: "persisted progress slices",
      state: {
        v: MADARIK_STATE_VERSION,
        anonId: TEST_ANON_ID,
        matrix: { bestLevel: 4, plays: 2 },
      },
    },
  ])("rejects $label", ({ state }) => {
    expect(madarikStateSchema.safeParse(state).success).toBe(false);
  });
});
