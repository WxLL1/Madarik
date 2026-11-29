import { describe, expect, it, vi } from "vitest";

import { addCivilDays, getRiyadhToday } from "@/lib/game/riyadh-date";
import { MADARIK_STORAGE_KEY } from "@/lib/store/persistence";
import type { Phase1State } from "@/lib/store/phase1-schema";
import { IMPORT_DEVICE_MARKER_KEY, LEGACY_STAGING_KEY } from "./import-keys";
import {
  discardLegacyPhase1Snapshot,
  preserveLegacyPhase1Data,
  readLegacyPhase1Snapshot,
} from "./legacy-phase1-snapshot";

const TEST_ANON_ID = "123e4567-e89b-42d3-a456-426614174000";
const TODAY = getRiyadhToday(new Date());

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }
  clear(): void {
    this.values.clear();
  }
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  key(): string | null {
    return null;
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function createPhase1State(): Phase1State {
  return {
    v: 1,
    anonId: TEST_ANON_ID,
    streak: { current: 3, best: 9, lastDate: "2026-11-27" },
    daily: {
      [addCivilDays(TODAY, -1)]: {
        status: "won",
        guesses: [
          [1, 1, 1, 1],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
          [4, 4, 4, 4],
        ],
        mistakes: 0,
        timeMs: 65_000,
      },
    },
    matrix: { bestLevel: 6, plays: 12 },
  };
}

function seedLegacyEnvelope(storage: Storage, state: Phase1State): void {
  storage.setItem(MADARIK_STORAGE_KEY, JSON.stringify({ state, version: 1 }));
}

describe("preserveLegacyPhase1Data", () => {
  it("stages an importable Phase 1 envelope once", () => {
    const storage = new MemoryStorage();
    const state = createPhase1State();
    seedLegacyEnvelope(storage, state);

    preserveLegacyPhase1Data({ storage, today: TODAY });

    expect(JSON.parse(storage.getItem(LEGACY_STAGING_KEY)!)).toEqual(state);
  });

  it("never stages twice", () => {
    const storage = new MemoryStorage();
    seedLegacyEnvelope(storage, createPhase1State());
    preserveLegacyPhase1Data({ storage, today: TODAY });

    // The store key has been rewritten by now; a re-run must still not touch
    // the staging copy (and must not re-read a v2 envelope as legacy).
    storage.setItem(
      MADARIK_STORAGE_KEY,
      JSON.stringify({ state: { v: 2, anonId: TEST_ANON_ID }, version: 2 }),
    );
    const setItem = vi.spyOn(storage, "setItem");
    preserveLegacyPhase1Data({ storage, today: TODAY });

    expect(setItem).not.toHaveBeenCalled();
  });

  it("stages nothing when the offer was already handled", () => {
    const storage = new MemoryStorage();
    storage.setItem(IMPORT_DEVICE_MARKER_KEY, "1");
    seedLegacyEnvelope(storage, createPhase1State());

    preserveLegacyPhase1Data({ storage, today: TODAY });

    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
  });

  it("stages nothing when nothing is importable", () => {
    const storage = new MemoryStorage();
    const state = createPhase1State();
    state.streak = { current: 0, best: 0, lastDate: null };
    state.daily = {};
    state.matrix = { bestLevel: 0, plays: 0 };
    seedLegacyEnvelope(storage, state);

    preserveLegacyPhase1Data({ storage, today: TODAY });

    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
  });

  it("stages nothing for a v2 envelope, a wrong version, or corrupt data", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      MADARIK_STORAGE_KEY,
      JSON.stringify({ state: { v: 2, anonId: TEST_ANON_ID }, version: 2 }),
    );
    preserveLegacyPhase1Data({ storage, today: TODAY });
    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();

    storage.removeItem(LEGACY_STAGING_KEY);
    storage.setItem(
      MADARIK_STORAGE_KEY,
      JSON.stringify({ state: createPhase1State(), version: 99 }),
    );
    preserveLegacyPhase1Data({ storage, today: TODAY });
    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();

    storage.setItem(MADARIK_STORAGE_KEY, "{not-json");
    expect(() => preserveLegacyPhase1Data({ storage, today: TODAY })).not.toThrow();
    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
  });
});

describe("readLegacyPhase1Snapshot", () => {
  it("reads the staging copy first", () => {
    const storage = new MemoryStorage();
    const staged = createPhase1State();
    staged.matrix = { bestLevel: 8, plays: 20 };
    storage.setItem(LEGACY_STAGING_KEY, JSON.stringify(staged));
    seedLegacyEnvelope(storage, createPhase1State());

    expect(readLegacyPhase1Snapshot({ getStorage: () => storage })).toEqual(staged);
  });

  it("falls back to a main key that has not been rewritten yet", () => {
    const storage = new MemoryStorage();
    const state = createPhase1State();
    seedLegacyEnvelope(storage, state);

    expect(readLegacyPhase1Snapshot({ getStorage: () => storage })).toEqual(state);
  });

  it("reads as absent without storage or with only non-legacy data", () => {
    expect(readLegacyPhase1Snapshot({ getStorage: () => undefined })).toBeNull();

    const storage = new MemoryStorage();
    storage.setItem(
      MADARIK_STORAGE_KEY,
      JSON.stringify({ state: { v: 2, anonId: TEST_ANON_ID }, version: 2 }),
    );
    expect(readLegacyPhase1Snapshot({ getStorage: () => storage })).toBeNull();

    expect(
      readLegacyPhase1Snapshot({ getStorage: () => new MemoryStorage() }),
    ).toBeNull();
  });

  it("reads a corrupt copy as absent", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_STAGING_KEY, "{not-json");
    expect(readLegacyPhase1Snapshot({ getStorage: () => storage })).toBeNull();
  });
});

describe("discardLegacyPhase1Snapshot", () => {
  it("removes the staging copy and tolerates failures", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_STAGING_KEY, "{}");

    discardLegacyPhase1Snapshot({ getStorage: () => storage });
    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();

    const failing = new MemoryStorage();
    vi.spyOn(failing, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "SecurityError");
    });
    expect(() =>
      discardLegacyPhase1Snapshot({ getStorage: () => failing }),
    ).not.toThrow();
  });
});
