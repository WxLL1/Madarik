import type { PersistStorage, StorageValue } from "zustand/middleware";
import { z } from "zod";

import {
  MADARIK_STATE_VERSION,
  madarikStateSchema,
  type MadarikPersistedState,
} from "./schema";

export const MADARIK_STORAGE_KEY = "madarik:v1";

const storageEnvelopeSchema = z
  .strictObject({
    state: z.unknown(),
    version: z.number().int().nonnegative(),
  })
  .refine((envelope) => Object.hasOwn(envelope, "state"), {
    message: "Persisted state is required",
    path: ["state"],
  })
  .transform((envelope): StorageValue<unknown> => ({
    state: envelope.state,
    version: envelope.version,
  }));

export function discardMadarikStorageValue(
  storage: Storage,
  key: string = MADARIK_STORAGE_KEY,
): void {
  try {
    storage.removeItem(key);
  } catch {
    // Storage can be unavailable even after a successful read. In-memory recovery
    // must still continue without turning a storage exception into an app crash.
  }
}

type StorageRead =
  | { readonly status: "empty" }
  | { readonly status: "unavailable" }
  | {
      readonly status: "value";
      readonly value: StorageValue<unknown>;
      readonly serialized: string;
    };

/**
 * Reads the JSON envelope and discards values that cannot be parsed. A failed
 * read is reported separately so callers never overwrite data they could not see.
 */
function readStorageValue(storage: Storage, key: string): StorageRead {
  let serialized: string | null;

  try {
    serialized = storage.getItem(key);
  } catch {
    return { status: "unavailable" };
  }

  if (serialized === null) {
    return { status: "empty" };
  }

  let json: unknown;
  try {
    json = JSON.parse(serialized);
  } catch {
    discardMadarikStorageValue(storage, key);
    return { status: "empty" };
  }

  const envelope = storageEnvelopeSchema.safeParse(json);
  if (!envelope.success) {
    discardMadarikStorageValue(storage, key);
    return { status: "empty" };
  }

  return { status: "value", value: envelope.data, serialized };
}

/**
 * Parses the JSON envelope before Zustand handles versioning. Invalid JSON or an
 * invalid envelope is discarded; the state itself is validated during merging.
 */
export function createMadarikStorage(
  storage: Storage,
): PersistStorage<MadarikPersistedState> {
  let lastSerialized: string | null = null;
  let hasReadSnapshot = true;

  return {
    getItem: (name) => {
      const read = readStorageValue(storage, name);
      hasReadSnapshot = read.status !== "unavailable";
      lastSerialized = read.status === "value" ? read.serialized : null;

      // The merge callback validates the unknown state before it enters the store.
      return read.status === "value"
        ? (read.value as StorageValue<MadarikPersistedState>)
        : null;
    },
    setItem: (name, value) => {
      // Never overwrite an existing value whose read failed. In-memory actions
      // remain usable, and a later successful rehydrate enables writes again.
      if (!hasReadSnapshot) {
        return;
      }

      let serialized: string;
      try {
        serialized = JSON.stringify(value);
      } catch {
        return;
      }

      // Zustand invokes its storage adapter after every setState call, even when
      // an action returned the same state. Avoid touching localStorage unless
      // the persisted envelope actually changed.
      if (serialized === lastSerialized) {
        return;
      }

      try {
        storage.setItem(name, serialized);
        lastSerialized = serialized;
        hasReadSnapshot = true;
      } catch {
        // Keep the in-memory store usable when storage is blocked or full.
      }
    },
    removeItem: (name) => {
      discardMadarikStorageValue(storage, name);
      lastSerialized = null;
      hasReadSnapshot = true;
    },
  };
}

export type MadarikStorageSnapshot =
  | { readonly status: "restored"; readonly state: MadarikPersistedState }
  | { readonly status: "empty" }
  | { readonly status: "unavailable" };

export interface MadarikPersistence {
  readonly storage: PersistStorage<MadarikPersistedState>;
  /**
   * Reads and validates the persisted state without writing. `empty` means the
   * stored value is absent or was discarded as corrupt; `unavailable` means the
   * read itself failed, so existing data must be left untouched.
   */
  read(): MadarikStorageSnapshot;
  /** Writes a complete state using the same envelope as the persist middleware. */
  save(state: MadarikPersistedState): void;
}

export function createMadarikPersistence(storage: Storage): MadarikPersistence {
  const persistStorage = createMadarikStorage(storage);

  return {
    storage: persistStorage,
    read: () => {
      const read = readStorageValue(storage, MADARIK_STORAGE_KEY);

      if (read.status !== "value") {
        return read;
      }

      if (read.value.version !== MADARIK_STATE_VERSION) {
        return { status: "empty" };
      }

      const parsedState = madarikStateSchema.safeParse(read.value.state);

      return parsedState.success
        ? { status: "restored", state: parsedState.data }
        : { status: "empty" };
    },
    save: (state) => {
      persistStorage.setItem(MADARIK_STORAGE_KEY, {
        state,
        version: MADARIK_STATE_VERSION,
      });
    },
  };
}

/**
 * Version 1 has no legacy schema to migrate from. Unsupported versions are
 * incompatible and reset through the rehydration error handler.
 */
export function migrateMadarikState(
  persistedState: unknown,
  version: number,
): MadarikPersistedState {
  if (version !== MADARIK_STATE_VERSION) {
    throw new RangeError(`Unsupported Madarik storage version: ${version}.`);
  }

  return madarikStateSchema.parse(persistedState);
}
