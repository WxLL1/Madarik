"use client";

import type { CivilDate } from "@/lib/game/riyadh-date";
import { MADARIK_STORAGE_KEY } from "@/lib/store/persistence";
import { phase1StateSchema, type Phase1State } from "@/lib/store/phase1-schema";
import { z } from "zod";
import { buildProgressImportPayload } from "./build-import-payload";
import { IMPORT_DEVICE_MARKER_KEY, LEGACY_STAGING_KEY } from "./import-keys";

export interface LegacySnapshotOptions {
  /** Defaults to browser localStorage; injectable for tests. */
  readonly getStorage?: () => Storage | undefined;
}

function defaultGetStorage(): Storage | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** One raw Phase 1 envelope: the v1 store's persisted { state, version }. */
const phase1EnvelopeSchema = z.strictObject({
  state: z.unknown(),
  version: z.literal(1),
});

/** Reads the main store key only while it still holds a Phase 1 (v1) envelope. */
function readLegacyEnvelope(storage: Storage): Phase1State | null {
  try {
    const raw = storage.getItem(MADARIK_STORAGE_KEY);
    if (raw === null) {
      return null;
    }

    const envelope = phase1EnvelopeSchema.safeParse(JSON.parse(raw));
    if (!envelope.success) {
      return null;
    }

    const state = phase1StateSchema.safeParse(envelope.data.state);
    return state.success ? state.data : null;
  } catch {
    return null;
  }
}

/**
 * The store factory's one-time staging step (PRD §5.6). The v2 store persists
 * only the anonymous ID, so its first write replaces the Phase 1 envelope —
 * but the import offer must keep working whenever that first sign-in happens.
 * While the offer is unhandled, an importable Phase 1 snapshot is copied once
 * to the staging key; the offer reads it from there, and handling the offer
 * (import, skip, ineligibility) deletes it. This copy is never a progress
 * source for gameplay, and a failure here is swallowed: losing the staging
 * copy only loses the offer, never data the server does not already own.
 */
export function preserveLegacyPhase1Data(input: {
  storage: Storage;
  today: CivilDate;
}): void {
  const { storage, today } = input;

  try {
    if (storage.getItem(LEGACY_STAGING_KEY) !== null) {
      return;
    }
    if (storage.getItem(IMPORT_DEVICE_MARKER_KEY) !== null) {
      return;
    }

    const legacy = readLegacyEnvelope(storage);
    if (legacy === null) {
      return;
    }
    if (buildProgressImportPayload({ today, snapshot: legacy }) === null) {
      return;
    }

    storage.setItem(LEGACY_STAGING_KEY, JSON.stringify(legacy));
  } catch {
    // Bookkeeping only: a failure here must never break store hydration.
  }
}

/**
 * The import offer's Phase 1 data: the staging copy first, then a main key
 * that has not been rewritten yet — the same session, before any store write.
 * A v2 envelope, a corrupt copy, or nothing at all reads as null, and the
 * offer simply never appears for fabricated data.
 */
export function readLegacyPhase1Snapshot({
  getStorage = defaultGetStorage,
}: LegacySnapshotOptions = {}): Phase1State | null {
  const storage = getStorage();
  if (storage === undefined) {
    return null;
  }

  for (const key of [LEGACY_STAGING_KEY, MADARIK_STORAGE_KEY]) {
    try {
      const raw = storage.getItem(key);
      if (raw === null) {
        continue;
      }

      if (key === MADARIK_STORAGE_KEY) {
        const legacy = readLegacyEnvelope(storage);
        if (legacy !== null) {
          return legacy;
        }
        continue;
      }

      const state = phase1StateSchema.safeParse(JSON.parse(raw));
      if (state.success) {
        return state.data;
      }
    } catch {
      // A corrupt copy is not data; move on.
    }
  }

  return null;
}

/** Handling the offer ends the staging copy's life. */
export function discardLegacyPhase1Snapshot({
  getStorage = defaultGetStorage,
}: LegacySnapshotOptions = {}): void {
  const storage = getStorage();
  if (storage === undefined) {
    return;
  }

  try {
    storage.removeItem(LEGACY_STAGING_KEY);
  } catch {
    // Already ended as far as the offer is concerned.
  }
}
