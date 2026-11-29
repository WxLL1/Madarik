"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { preserveLegacyPhase1Data } from "@/lib/progress-import/legacy-phase1-snapshot";
import { generateAnonId } from "./anon-id";
import {
  MADARIK_STORAGE_KEY,
  createMadarikPersistence,
  discardMadarikStorageValue,
  migrateMadarikState,
  recoverAnonId,
} from "./persistence";
import {
  MADARIK_STATE_VERSION,
  createInitialMadarikState,
  madarikStateSchema,
  type MadarikPersistedState,
} from "./schema";

export interface CreateMadarikStoreOptions {
  readonly storage?: Storage;
  readonly createAnonId?: () => string;
}

function getBrowserStorage(): Storage | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function selectPersistedState(state: MadarikPersistedState): MadarikPersistedState {
  return {
    v: state.v,
    anonId: state.anonId,
  };
}

export function createMadarikStore({
  storage = getBrowserStorage(),
  createAnonId = generateAnonId,
}: CreateMadarikStoreOptions = {}) {
  // Before anything can rewrite the store's key: while the import offer is
  // unhandled, an importable Phase 1 envelope is staged once (PRD §5.6) — the
  // v2 store's first write would otherwise destroy the import's data source.
  if (storage) {
    preserveLegacyPhase1Data({
      storage,
      today: getRiyadhToday(new Date()),
    });
  }

  const persistence = storage ? createMadarikPersistence(storage) : undefined;
  const snapshot = persistence?.read();

  // Reuse the persisted identifier so a new anonymous ID is generated only when
  // no valid one exists. The migration has already validated it in that case.
  const initialState = createInitialMadarikState(
    snapshot?.status === "restored" ? snapshot.state.anonId : createAnonId(),
  );

  const store = create<MadarikPersistedState>()(
    persist(() => initialState, {
      name: MADARIK_STORAGE_KEY,
      version: MADARIK_STATE_VERSION,
      storage: persistence?.storage,
      partialize: selectPersistedState,
      /* migrateMadarikState throws for an unsupported stored version, but
       * zustand's hydration error path never sets hasHydrated, so a rejection
       * here would leave every consumer gated on hydration forever (M10.4:
       * a wrong-version value bricked the shell on the loading screen). An
       * incompatible version therefore migrates to a fresh valid state,
       * keeping the persisted anonymous identity when it is still valid. */
      migrate: (persistedState, version) => {
        try {
          return migrateMadarikState(persistedState, version);
        } catch {
          if (storage) {
            discardMadarikStorageValue(storage);
          }
          return createInitialMadarikState(recoverAnonId(persistedState));
        }
      },
      merge: (persistedState, currentState) => {
        if (persistedState === undefined) {
          return currentState;
        }

        const parsedState = madarikStateSchema.safeParse(persistedState);

        if (parsedState.success) {
          return { ...currentState, ...parsedState.data };
        }

        if (storage) {
          discardMadarikStorageValue(storage);
        }
        return currentState;
      },
      onRehydrateStorage: () => (_state, error) => {
        if (error !== undefined && storage) {
          discardMadarikStorageValue(storage);
        }
      },
    }),
  );

  // Zustand writes only after the next state change. A freshly generated
  // anonymous ID must survive a reload before the first action, so persist the
  // initial state once. Unreadable storage is never overwritten.
  if (persistence && snapshot?.status === "empty") {
    persistence.save(selectPersistedState(store.getState()));
  }

  return store;
}

export const useMadarikStore = createMadarikStore();
