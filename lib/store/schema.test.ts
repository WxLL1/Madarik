import { describe, expect, expectTypeOf, it } from "vitest";

import {
  DEFAULT_MADARIK_PREFS,
  MADARIK_STATE_VERSION,
  createInitialMadarikState,
  madarikPrefsSchema,
  madarikStateSchema,
  resolveMadarikPrefs,
  type MadarikPersistedState,
} from "./schema";

const TEST_ANON_ID = "123e4567-e89b-42d3-a456-426614174000";

function createValidState(): MadarikPersistedState {
  return { v: 2, anonId: TEST_ANON_ID };
}

describe("madarikStateSchema (v2)", () => {
  it("persists the anonymous identity and optional non-essential UI prefs (PRD §6)", () => {
    const state = createValidState();
    const withPrefs: MadarikPersistedState = {
      ...state,
      prefs: { soundEnabled: false, hapticsEnabled: true },
    };

    expect(madarikStateSchema.parse(state)).toEqual(state);
    expect(madarikStateSchema.parse(withPrefs)).toEqual(withPrefs);
    expectTypeOf(state.v).toEqualTypeOf<2>();
  });

  it("resolves default UI preferences when omitted", () => {
    expect(resolveMadarikPrefs(undefined)).toEqual(DEFAULT_MADARIK_PREFS);
    expect(resolveMadarikPrefs({ soundEnabled: false, hapticsEnabled: false })).toEqual(
      {
        soundEnabled: false,
        hapticsEnabled: false,
      },
    );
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
    {
      label: "malformed prefs types",
      state: {
        v: MADARIK_STATE_VERSION,
        anonId: TEST_ANON_ID,
        prefs: { soundEnabled: "yes", hapticsEnabled: true },
      },
    },
    {
      label: "extra progress fields inside prefs",
      state: {
        v: MADARIK_STATE_VERSION,
        anonId: TEST_ANON_ID,
        prefs: { soundEnabled: true, hapticsEnabled: true, score: 100 },
      },
    },
  ])("rejects $label", ({ state }) => {
    expect(madarikStateSchema.safeParse(state).success).toBe(false);
    expect(
      madarikPrefsSchema.safeParse((state as { prefs?: unknown }).prefs).success,
    ).toBe(false);
  });
});
