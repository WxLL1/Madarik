"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { DailyGameState } from "@/lib/game/daily-connections";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { updateMatrixBestLevel } from "@/lib/game/matrix";
import { updateStreak } from "@/lib/game/streak";
import { generateAnonId } from "./anon-id";
import { anonIdSchema } from "./anon-id";
import {
  MADARIK_STORAGE_KEY,
  createMadarikPersistence,
  discardMadarikStorageValue,
  migrateMadarikState,
} from "./persistence";
import {
  MADARIK_STATE_VERSION,
  civilDateSchema,
  createInitialMadarikState,
  dailyRecordSchema,
  madarikStateSchema,
  matrixStateSchema,
  type MadarikDailyRecord,
  type MadarikPersistedState,
} from "./schema";

export interface MadarikActions {
  /** Creates an empty attempt once; replaying an existing day is a no-op. */
  readonly startDaily: (puzzleDate: CivilDate) => void;
  /** Persists the next game-engine result, including a terminal final guess. */
  readonly recordDailyGuess: (attempt: DailyGameState) => void;
  /** Records elapsed time and commits the streak for a finished attempt. */
  readonly finishDaily: (puzzleDate: CivilDate, timeMs: number) => void;
  /** Idempotently repairs a missing streak commit for an already-finished day. */
  readonly commitStreak: (puzzleDate: CivilDate) => void;
  /** Counts one completed practice game and retains the highest level reached. */
  readonly recordMatrixPlay: (highestLevelReached: number) => void;
  /** Clears local progress without changing the anonymous identity. */
  readonly reset: () => void;
}

export type MadarikStoreState = MadarikPersistedState & {
  readonly actions: MadarikActions;
};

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

function selectPersistedState(state: MadarikStoreState): MadarikPersistedState {
  return {
    v: state.v,
    anonId: state.anonId,
    streak: state.streak,
    daily: state.daily,
    matrix: state.matrix,
  };
}

function toDailyRecord(attempt: DailyGameState, timeMs: number): MadarikDailyRecord {
  return dailyRecordSchema.parse({
    status: attempt.status,
    guesses: attempt.guesses,
    mistakes: attempt.mistakes,
    timeMs,
  });
}

function areGuessesEqual(
  left: MadarikDailyRecord["guesses"],
  right: MadarikDailyRecord["guesses"],
): boolean {
  return (
    left.length === right.length &&
    left.every((guess, index) =>
      guess.every((difficulty, tile) => difficulty === right[index]?.[tile]),
    )
  );
}

function areDailyRecordsEqual(
  left: MadarikDailyRecord,
  right: MadarikDailyRecord,
): boolean {
  return (
    left.status === right.status &&
    left.mistakes === right.mistakes &&
    left.timeMs === right.timeMs &&
    areGuessesEqual(left.guesses, right.guesses)
  );
}

function recoverAnonId(persistedState: unknown): string {
  const anonId = anonIdSchema.safeParse(
    (persistedState as { anonId?: unknown } | null)?.anonId,
  );
  return anonId.success ? anonId.data : generateAnonId();
}

export function createMadarikStore({
  storage = getBrowserStorage(),
  createAnonId = generateAnonId,
}: CreateMadarikStoreOptions = {}) {
  const persistence = storage ? createMadarikPersistence(storage) : undefined;
  const snapshot = persistence?.read();

  // Reuse the persisted identifier so a new anonymous ID is generated only when
  // no valid one exists. The schema has already validated it in that case.
  const initialState = createInitialMadarikState(
    snapshot?.status === "restored" ? snapshot.state.anonId : createAnonId(),
  );

  const store = create<MadarikStoreState>()(
    persist(
      (set, get) => ({
        ...initialState,
        actions: {
          startDaily: (puzzleDate) => {
            const date = civilDateSchema.parse(puzzleDate);
            const current = get().daily[date];
            if (current) {
              return;
            }

            const record = dailyRecordSchema.parse({
              status: "in_progress",
              guesses: [],
              mistakes: 0,
              timeMs: 0,
            });
            set((state) => ({
              daily: { ...state.daily, [date]: record },
            }));
          },

          recordDailyGuess: (attempt) => {
            const date = civilDateSchema.parse(attempt.puzzleDate);
            const current = get().daily[date];

            // Exactly one new engine result can be appended per call. A terminal
            // record is immutable, which prevents a second attempt on that day.
            if (
              !current ||
              current.status !== "in_progress" ||
              attempt.guesses.length !== current.guesses.length + 1
            ) {
              return;
            }

            const record = toDailyRecord(attempt, current.timeMs);
            if (areDailyRecordsEqual(current, record)) {
              return;
            }

            set((state) => ({
              daily: { ...state.daily, [date]: record },
            }));
          },

          finishDaily: (puzzleDate, timeMs) => {
            const date = civilDateSchema.parse(puzzleDate);
            const current = get().daily[date];
            if (!current || current.status === "in_progress") {
              return;
            }

            const record = dailyRecordSchema.parse({ ...current, timeMs });
            const streak = updateStreak(get().streak, date);
            if (areDailyRecordsEqual(current, record) && streak === get().streak) {
              return;
            }

            set((state) => ({
              daily: { ...state.daily, [date]: record },
              streak,
            }));
          },

          commitStreak: (puzzleDate) => {
            const date = civilDateSchema.parse(puzzleDate);
            const current = get().daily[date];
            if (!current || current.status === "in_progress") {
              return;
            }

            const streak = updateStreak(get().streak, date);
            if (streak !== get().streak) {
              set({ streak });
            }
          },

          recordMatrixPlay: (highestLevelReached) => {
            const matrix = matrixStateSchema.parse({
              bestLevel: updateMatrixBestLevel(
                get().matrix.bestLevel,
                highestLevelReached,
              ),
              plays: get().matrix.plays + 1,
            });
            set({ matrix });
          },

          reset: () => {
            const state = get();
            const initial = createInitialMadarikState(state.anonId);
            if (
              state.streak.current === 0 &&
              state.streak.best === 0 &&
              state.streak.lastDate === null &&
              Object.keys(state.daily).length === 0 &&
              state.matrix.bestLevel === 0 &&
              state.matrix.plays === 0
            ) {
              return;
            }

            set({
              streak: initial.streak,
              daily: initial.daily,
              matrix: initial.matrix,
            });
          },
        },
      }),
      {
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
      },
    ),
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

function subscribeToMadarikHydration(onStoreChange: () => void): () => void {
  const persistApi = useMadarikStore.persist;
  if (!persistApi) {
    return () => undefined;
  }

  const unsubscribeHydrate = persistApi.onHydrate(onStoreChange);
  const unsubscribeFinish = persistApi.onFinishHydration(onStoreChange);
  return () => {
    unsubscribeHydrate();
    unsubscribeFinish();
  };
}

/**
 * Gates persisted values behind hydration. The server snapshot is always false,
 * so the first client render matches SSR even when synchronous localStorage has
 * already rehydrated the module-level store.
 */
export function useMadarikHydration(): boolean {
  return useSyncExternalStore(
    subscribeToMadarikHydration,
    () => useMadarikStore.persist?.hasHydrated() ?? true,
    () => false,
  );
}
