"use client";

import { create, type StoreApi, type UseBoundStore } from "zustand";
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
  DEFAULT_MADARIK_PREFS,
  MADARIK_STATE_VERSION,
  createInitialMadarikState,
  madarikPrefsSchema,
  madarikStateSchema,
  resolveMadarikPrefs,
  type MadarikPersistedState,
  type MadarikPrefs,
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
    ...(state.prefs !== undefined ? { prefs: state.prefs } : {}),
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

  // Reuse the persisted identifier and UI preferences so valid settings
  // survive reloads without unnecessary writes.
  const initialState = createInitialMadarikState(
    snapshot?.status === "restored"
      ? snapshot.state.anonId
      : snapshot?.status === "empty" && snapshot.recoveredAnonId !== undefined
        ? snapshot.recoveredAnonId
        : createAnonId(),
    snapshot?.status === "restored" ? snapshot.state.prefs : undefined,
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

export function readMadarikPrefs(
  store: Pick<StoreApi<MadarikPersistedState>, "getState"> = useMadarikStore,
): MadarikPrefs {
  return resolveMadarikPrefs(store.getState().prefs);
}

export function updateMadarikPrefs(
  patch: Partial<MadarikPrefs>,
  store: Pick<
    StoreApi<MadarikPersistedState>,
    "getState" | "setState"
  > = useMadarikStore,
): MadarikPrefs {
  const current = resolveMadarikPrefs(store.getState().prefs);
  const parsed = madarikPrefsSchema.safeParse({
    soundEnabled: patch.soundEnabled ?? current.soundEnabled,
    hapticsEnabled: patch.hapticsEnabled ?? current.hapticsEnabled,
  });
  if (!parsed.success) {
    return current;
  }
  store.setState({ prefs: parsed.data });
  return parsed.data;
}

export function setMadarikSoundEnabled(
  enabled: boolean,
  store: Pick<
    StoreApi<MadarikPersistedState>,
    "getState" | "setState"
  > = useMadarikStore,
): MadarikPrefs {
  return updateMadarikPrefs({ soundEnabled: enabled }, store);
}

export function setMadarikHapticsEnabled(
  enabled: boolean,
  store: Pick<
    StoreApi<MadarikPersistedState>,
    "getState" | "setState"
  > = useMadarikStore,
): MadarikPrefs {
  return updateMadarikPrefs({ hapticsEnabled: enabled }, store);
}

export function toggleMadarikSound(
  store: Pick<
    StoreApi<MadarikPersistedState>,
    "getState" | "setState"
  > = useMadarikStore,
): boolean {
  const current = readMadarikPrefs(store);
  return updateMadarikPrefs({ soundEnabled: !current.soundEnabled }, store)
    .soundEnabled;
}

export function toggleMadarikHaptics(
  store: Pick<
    StoreApi<MadarikPersistedState>,
    "getState" | "setState"
  > = useMadarikStore,
): boolean {
  const current = readMadarikPrefs(store);
  return updateMadarikPrefs({ hapticsEnabled: !current.hapticsEnabled }, store)
    .hapticsEnabled;
}

export function useMadarikSoundEnabled(
  store: UseBoundStore<StoreApi<MadarikPersistedState>> = useMadarikStore,
): boolean {
  return store(
    (state) => state.prefs?.soundEnabled ?? DEFAULT_MADARIK_PREFS.soundEnabled,
  );
}

export function useMadarikHapticsEnabled(
  store: UseBoundStore<StoreApi<MadarikPersistedState>> = useMadarikStore,
): boolean {
  return store(
    (state) => state.prefs?.hapticsEnabled ?? DEFAULT_MADARIK_PREFS.hapticsEnabled,
  );
}
