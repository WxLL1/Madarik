import { describe, expect, it, vi } from "vitest";

import { createMadarikStore } from "./madarik-store";
import { anonIdSchema } from "./anon-id";
import { MADARIK_STORAGE_KEY, migrateMadarikState } from "./persistence";
import { createInitialMadarikState, type MadarikPersistedState } from "./schema";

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
    streak: state.streak,
    daily: state.daily,
    matrix: state.matrix,
  };
}

function seedStorage(storage: Storage, state: unknown, version: number = 1): void {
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
  return {
    ...createInitialMadarikState(TEST_ANON_ID),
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

describe("Madarik store persistence", () => {
  it("writes to madarik:v1 and restores an in-progress record", () => {
    const storage = new MemoryStorage();
    const store = createTestStore(storage);
    const daily = createValidState().daily;

    store.setState({ daily });

    const serialized = storage.getItem(MADARIK_STORAGE_KEY);
    expect(serialized).not.toBeNull();
    const storedValue: unknown = JSON.parse(serialized!);
    expect(storedValue).toMatchObject({ version: 1, state: { v: 1 } });

    const restoredStore = createTestStore(storage, OTHER_ANON_ID);
    expect(getPersistedState(restoredStore)).toEqual(getPersistedState(store));
    expect(restoredStore.getState().daily).toEqual(daily);
    expect(restoredStore.getState().anonId).toBe(TEST_ANON_ID);
  });

  it("hydrates every valid current-version field without rewriting it", () => {
    const storage = new MemoryStorage();
    const state = createValidState();
    seedStorage(storage, state);
    const setItem = vi.spyOn(storage, "setItem");

    const store = createTestStore(storage, OTHER_ANON_ID);

    expect(getPersistedState(store)).toEqual(state);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("resets and replaces malformed JSON without throwing", () => {
    const storage = new MemoryStorage();
    storage.setItem(MADARIK_STORAGE_KEY, "{not-json");

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("resets and replaces an invalid storage envelope", () => {
    const storage = new MemoryStorage();
    storage.setItem(MADARIK_STORAGE_KEY, JSON.stringify({ state: createValidState() }));

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("resets and replaces schema-invalid state instead of partially merging it", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, {
      ...createValidState(),
      matrix: { bestLevel: 4, plays: -1 },
    });

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("resets an incompatible inner schema version", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, { ...createValidState(), v: 2 });

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("routes an incompatible outer version through migration and resets safely", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createValidState(), 0);

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).state).toEqual(
      createInitialMadarikState(TEST_ANON_ID),
    );
  });

  it("completes hydration for an unsupported stored version and keeps the anon ID", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createValidState(), 99);

    const store = createTestStore(storage);

    /* zustand's persist error path never sets hasHydrated, so an incompatible
     * version must migrate to a fresh valid state instead of rejecting —
     * otherwise every hydration-gated consumer waits forever (M10.4). */
    expect(store.persist.hasHydrated()).toBe(true);
    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(readStoredEnvelope(storage).version).toBe(1);
  });

  it("does not discard or overwrite data after a transient storage read failure", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, createValidState());
    const removeItem = vi.spyOn(storage, "removeItem");
    const setItem = vi.spyOn(storage, "setItem");
    vi.spyOn(storage, "getItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "SecurityError");
    });

    const store = createTestStore(storage);

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    store.getState().actions.recordMatrixPlay(2);
    expect(store.getState().matrix).toEqual({ bestLevel: 2, plays: 1 });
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

    expect(() => store.setState({ matrix: { bestLevel: 4, plays: 2 } })).not.toThrow();
    expect(store.getState().matrix).toEqual({ bestLevel: 4, plays: 2 });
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
      version: 1,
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

  it("replaces an invalid stored ID with a validated one and resets progress", () => {
    const storage = new MemoryStorage();
    seedStorage(storage, { ...createValidState(), anonId: "local" });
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

describe("Madarik store actions", () => {
  it("counts matrix plays and keeps the highest level ever reached", () => {
    const store = createTestStore(new MemoryStorage());

    store.getState().actions.recordMatrixPlay(4);
    store.getState().actions.recordMatrixPlay(2);

    expect(store.getState().matrix).toEqual({ bestLevel: 4, plays: 2 });
    expect(() => store.getState().actions.recordMatrixPlay(0)).toThrow(RangeError);
    expect(store.getState().matrix).toEqual({ bestLevel: 4, plays: 2 });
  });

  it("resets progress while preserving the anonymous ID and actions", () => {
    const storage = new MemoryStorage();
    const store = createTestStore(storage);
    store.setState(createValidState());

    store.getState().actions.reset();

    expect(getPersistedState(store)).toEqual(createInitialMadarikState(TEST_ANON_ID));
    expect(typeof store.getState().actions.recordMatrixPlay).toBe("function");
    const setItem = vi.spyOn(storage, "setItem");
    store.getState().actions.reset();
    expect(setItem).not.toHaveBeenCalled();
  });

  it("does not write when even a direct state update leaves data unchanged", () => {
    const storage = new MemoryStorage();
    const store = createTestStore(storage);
    const setItem = vi.spyOn(storage, "setItem");

    store.setState({ matrix: store.getState().matrix });

    expect(setItem).not.toHaveBeenCalled();
    store.getState().actions.recordMatrixPlay(1);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it("persists data only, never action functions", () => {
    const storage = new MemoryStorage();
    const store = createTestStore(storage);
    store.getState().actions.recordMatrixPlay(3);

    expect(readStoredEnvelope(storage).state).toEqual(getPersistedState(store));
    expect(readStoredEnvelope(storage).state).not.toHaveProperty("actions");
  });
});

describe("migrateMadarikState", () => {
  it("validates state supplied for the current schema", () => {
    const state = createValidState();

    expect(migrateMadarikState(state, 1)).toEqual(state);
  });

  it.each([0, 2, -1])("rejects unsupported version %i", (version) => {
    expect(() => migrateMadarikState(createValidState(), version)).toThrow(RangeError);
  });
});
