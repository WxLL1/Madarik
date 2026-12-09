import { describe, expect, it, vi } from "vitest";

import {
  IMPORT_DEVICE_MARKER_KEY,
  LEGACY_STAGING_KEY,
} from "@/lib/progress-import/import-keys";
import { addCivilDays, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createMadarikStore } from "./madarik-store";
import { anonIdSchema } from "./anon-id";
import { MADARIK_STORAGE_KEY, migrateMadarikState } from "./persistence";
import { createInitialMadarikState, type MadarikPersistedState } from "./schema";
import type { Phase1State } from "./phase1-schema";

const TEST_ANON_ID = "123e4567-e89b-42d3-a456-426614174000";
const OTHER_ANON_ID = "123e4567-e89b-42d3-a456-426614174001";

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

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function createTestStore(storage: Storage, anonId = TEST_ANON_ID) {
  return createMadarikStore({ storage, createAnonId: () => anonId });
}

function getPersistedState(
  store: ReturnType<typeof createTestStore>,
): MadarikPersistedState {
  const state = store.getState();
  return {
    v: state.v,
    anonId: state.anonId,
  };
}

function seedStorage(storage: Storage, state: unknown, version: number): void {
  storage.setItem(MADARIK_STORAGE_KEY, JSON.stringify({ state, version }));
}

function readStoredEnvelope(storage: Storage): { state: unknown; version: unknown } {
  const serialized = storage.getItem(MADARIK_STORAGE_KEY);
  if (serialized === null) {
    throw new Error("Expected a persisted value.");
  }

  return JSON.parse(serialized) as { state: unknown; version: unknown };
}

function createValidState(): MadarikPersistedState {
  return createInitialMadarikState(TEST_ANON_ID);
}

function createPhase1State(): Phase1State {
  return {
    v: 1,
    anonId: TEST_ANON_ID,
    streak: { current: 3, best: 5, lastDate: "2026-11-21" },
    daily: {
      "2026-11-22": {
        status: "in_progress",
        guesses: [[1, 2, 3, 4]],
        mistakes: 1,
        timeMs: 65_000,
      },
    },
    matrix: { bestLevel: 4, plays: 2 },
  };
}

/** A finished daily record inside the store factory's own import window. */
function createPhase1StateWithImportableHistory(): Phase1State {
  const today = getRiyadhToday(new Date());
  const state = createPhase1State();
  state.daily = {
    [addCivilDays(today, -1)]: {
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
  };

  return state;
}

describe("Madarik store persistence (v2: anonymous identity only)", () => {
  it("writes only the anonymous identity and restores it across reloads", () => {
    const storage = new MemoryStorage();
    const store = createTestStore(storage);

    store.setState({ anonId: OTHER_ANON_ID });

    const serialized = storage.getItem(MADARIK_STORAGE_KEY);
    expect(serialized).not.toBeNull();
    expect(JSON.parse(serialized!)).toEqual({
      version: 2,
      state: { v: 2, anonId: OTHER_ANON_ID },
    });

    const restoredStore = createTestStore(storage, TEST_ANON_ID);
    expect(getPersistedState(restoredStore)).toEqual(getPersistedState(store));
    expect(restoredStore.getState().anonId).toBe(OTHER_ANON_ID);
  });

  it("hydrates a current-version envelope without rewriting it", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createValidState(), 2);
    const setItem = vi.spyOn(storage, "setItem");

    const store = createTestStore(storage, OTHER_ANON_ID);

    expect(getPersistedState(store)).toEqual(createValidState());
    expect(setItem).not.toHaveBeenCalled();
  });

  it("holds no progress slices and no actions in memory or storage", () => {
    const storage = new MemoryStorage();
    const store = createTestStore(storage);

    expect(store.getState()).toEqual(createValidState());
    expect(store.getState()).not.toHaveProperty("actions");
    expect(readStoredEnvelope(storage).state).toEqual(createValidState());
  });

  it("discards malformed JSON and saves a fresh state", () => {
    const storage = new MemoryStorage();
    storage.setItem(MADARIK_STORAGE_KEY, "{not-json");

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage)).toEqual({
      version: 2,
      state: createInitialMadarikState(TEST_ANON_ID),
    });
  });

  it("discards an invalid storage envelope and saves a fresh state", () => {
    const storage = new MemoryStorage();
    storage.setItem(MADARIK_STORAGE_KEY, JSON.stringify({ state: createValidState() }));

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("discards schema-invalid state instead of partially merging it", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, { ...createValidState(), anonId: "local" }, 2);

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("discards an incompatible inner schema version", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, { ...createValidState(), v: 1 }, 2);

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("routes an incompatible outer version through migration to a fresh state", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createPhase1State(), 0);

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage)).toEqual({
      version: 2,
      state: createInitialMadarikState(TEST_ANON_ID),
    });
  });

  it("completes hydration for an unsupported stored version and keeps the anon ID", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createPhase1State(), 99);

    const store = createTestStore(storage);

    /* zustand's persist error path never sets hasHydrated, so an incompatible
     * version must migrate to a fresh valid state instead of rejecting —
     * otherwise every consumer waits forever (M10.4). */
    expect(store.persist.hasHydrated()).toBe(true);
    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage)).toEqual({
      version: 2,
      state: createInitialMadarikState(TEST_ANON_ID),
    });
  });

  it("does not discard or overwrite data after a transient storage read failure", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createValidState(), 2);
    const removeItem = vi.spyOn(storage, "removeItem");
    const setItem = vi.spyOn(storage, "setItem");
    vi.spyOn(storage, "getItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "SecurityError");
    });

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    store.setState({ anonId: OTHER_ANON_ID });
    expect(store.getState().anonId).toBe(OTHER_ANON_ID);
    expect(removeItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it("continues with in-memory defaults when invalid data cannot be removed", () => {
    const storage = new MemoryStorage();
    storage.setItem(MADARIK_STORAGE_KEY, "invalid");
    vi.spyOn(storage, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "SecurityError");
    });

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
  });

  it("keeps in-memory updates working when storage writes fail", () => {
    const storage = new MemoryStorage();
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    const store = createTestStore(storage);

    expect(() => store.setState({ anonId: OTHER_ANON_ID })).not.toThrow();
    expect(store.getState().anonId).toBe(OTHER_ANON_ID);
  });
});

describe("Phase 1 migration and the legacy staging copy", () => {
  it("migrates a v1 envelope: anon ID kept, progress dropped, envelope rewritten", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createPhase1State(), 1);

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage)).toEqual({
      version: 2,
      state: createInitialMadarikState(TEST_ANON_ID),
    });
  });

  it("stages importable Phase 1 data so the one-time offer survives the rewrite", () => {
    const storage = new MemoryStorage();
    const state = createPhase1StateWithImportableHistory();
    seedStorage(storage, state, 1);

    createTestStore(storage);

    const staged = storage.getItem(LEGACY_STAGING_KEY);
    expect(staged).not.toBeNull();
    expect(JSON.parse(staged!)).toEqual(state);
    // The store's own envelope is v2 now; the staging copy is the only place
    // the import offer can still read the Phase 1 data from.
    expect(readStoredEnvelope(storage).version).toBe(2);
  });

  it("stages nothing when the offer was already handled on this device", () => {
    const storage = new MemoryStorage();
    storage.setItem(IMPORT_DEVICE_MARKER_KEY, "1");
    seedStorage(storage, createPhase1State(), 1);

    createTestStore(storage);

    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
  });

  it("stages nothing when the Phase 1 data holds nothing importable", () => {
    const storage = new MemoryStorage();
    const empty = createPhase1State();
    empty.streak = { current: 0, best: 0, lastDate: null };
    empty.daily = {};
    empty.matrix = { bestLevel: 0, plays: 0 };
    seedStorage(storage, empty, 1);

    createTestStore(storage);

    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
  });

  it("stages nothing for a corrupt Phase 1 envelope and still recovers the ID", () => {
    const storage = new MemoryStorage();
    const corrupt = createPhase1State();
    corrupt.streak = { current: 5, best: 4, lastDate: "2026-11-21" };
    seedStorage(storage, corrupt, 1);

    const store = createTestStore(storage);

    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
    expect(store.getState().anonId).toBe(TEST_ANON_ID);
  });
});

describe("anonymous ID lifecycle", () => {
  it("creates and persists the ID once on the first visit", () => {
    const storage = new MemoryStorage();
    const createAnonId = vi.fn(() => TEST_ANON_ID);

    const store = createMadarikStore({ storage, createAnonId });

    expect(createAnonId).toHaveBeenCalledTimes(1);
    expect(store.getState().anonId).toBe(TEST_ANON_ID);
    expect(readStoredEnvelope(storage)).toEqual({
      state: createInitialMadarikState(TEST_ANON_ID),
      version: 2,
    });
  });

  it("keeps the same ID across reloads before any gameplay", () => {
    const storage = new MemoryStorage();
    const first = createMadarikStore({ storage, createAnonId: () => TEST_ANON_ID });
    const createAnonId = vi.fn(() => OTHER_ANON_ID);

    const second = createMadarikStore({ storage, createAnonId });

    expect(first.getState().anonId).toBe(TEST_ANON_ID);
    expect(second.getState().anonId).toBe(TEST_ANON_ID);
    expect(createAnonId).not.toHaveBeenCalled();
  });

  it("replaces an invalid stored ID with a validated one", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, { ...createValidState(), anonId: "local" }, 2);
    const createAnonId = vi.fn(() => OTHER_ANON_ID);

    const store = createMadarikStore({ storage, createAnonId });

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(OTHER_ANON_ID));
    expect(createAnonId).toHaveBeenCalledTimes(1);
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(OTHER_ANON_ID),
    );
  });

  it("generates a valid UUID when no generator is supplied", () => {
    const storage = new MemoryStorage();

    const store = createMadarikStore({ storage });

    expect(anonIdSchema.safeParse(store.getState().anonId).success).toBe(true);
    expect(readStoredEnvelope(storage).state).toEqual(getPersistedState(store));
  });
});

describe("migrateMadarikState", () => {
  it("validates state supplied for the current schema", () => {
    const state = createValidState();

    expect(migrateMadarikState(state, 2)).toEqual(state);
  });

  it("migrates a valid Phase 1 state by keeping only the anonymous identity", () => {
    const legacy = createPhase1State();

    expect(migrateMadarikState(legacy, 1)).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("recovers the anon ID from a corrupt Phase 1 state", () => {
    const legacy: unknown = { ...createPhase1State(), streak: { broken: true } };

    expect(migrateMadarikState(legacy, 1)).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it.each([0, -1, 3])("rejects unsupported version %i", (version) => {
    expect(() => migrateMadarikState(createValidState(), version)).toThrow(RangeError);
  });
});

describe("non-essential UI prefs persistence and corrupt recovery (E8.4)", () => {
  it("hydrates legacy v2 snapshots without prefs using default sound & haptics enabled", async () => {
    const { readMadarikPrefs, toggleMadarikSound, setMadarikHapticsEnabled } =
      await import("./madarik-store");
    const storage = new MemoryStorage();
    seedStorage(storage, createValidState(), 2);

    const store = createTestStore(storage);
    expect(readMadarikPrefs(store)).toEqual({
      soundEnabled: true,
      hapticsEnabled: true,
    });

    expect(toggleMadarikSound(store)).toBe(false);
    setMadarikHapticsEnabled(false, store);

    expect(readStoredEnvelope(storage)).toEqual({
      version: 2,
      state: {
        v: 2,
        anonId: TEST_ANON_ID,
        prefs: { soundEnabled: false, hapticsEnabled: false },
      },
    });

    const restored = createTestStore(storage, OTHER_ANON_ID);
    expect(readMadarikPrefs(restored)).toEqual({
      soundEnabled: false,
      hapticsEnabled: false,
    });
    expect(restored.getState().anonId).toBe(TEST_ANON_ID);
  });

  it("recovers cleanly from corrupt prefs while preserving valid anonId", async () => {
    const { readMadarikPrefs } = await import("./madarik-store");
    const storage = new MemoryStorage();
    seedStorage(
      storage,
      {
        v: 2,
        anonId: OTHER_ANON_ID,
        prefs: { soundEnabled: "invalid", hapticsEnabled: 123, xp: 999 },
      },
      2,
    );

    const store = createTestStore(storage, TEST_ANON_ID);
    expect(store.getState().anonId).toBe(OTHER_ANON_ID);
    expect(readMadarikPrefs(store)).toEqual({
      soundEnabled: true,
      hapticsEnabled: true,
    });
    expect(readStoredEnvelope(storage)).toEqual({
      version: 2,
      state: { v: 2, anonId: OTHER_ANON_ID },
    });
  });
});
