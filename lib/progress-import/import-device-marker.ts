"use client";

import { IMPORT_DEVICE_MARKER_KEY, LEGACY_STAGING_KEY } from "./import-keys";

export interface ImportMarkerOptions {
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

/**
 * The import runs once per device (PRD §5.6). The marker lives outside the
 * persisted store on purpose — it is import bookkeeping, not progress data —
 * following the first-visit marker precedent. A handled marker means the
 * account on this device imported, or the user explicitly skipped, and the
 * device is never asked again.
 */
export function readImportHandled({
  getStorage = defaultGetStorage,
}: ImportMarkerOptions = {}): boolean {
  const storage = getStorage();
  if (storage === undefined) {
    return false;
  }

  try {
    return storage.getItem(IMPORT_DEVICE_MARKER_KEY) !== null;
  } catch {
    return false;
  }
}

/** A failed write reads as "not handled"; the offer may appear again. */
export function markImportHandled({
  getStorage = defaultGetStorage,
}: ImportMarkerOptions = {}): void {
  const storage = getStorage();
  if (storage === undefined) {
    return;
  }

  try {
    storage.setItem(IMPORT_DEVICE_MARKER_KEY, "1");
    // Handling the offer — importing, skipping, or learning the account is
    // ineligible — also ends the legacy staging copy's life: this device will
    // never be asked again, so the staged Phase 1 snapshot is worthless now.
    storage.removeItem(LEGACY_STAGING_KEY);
  } catch {
    // The offer was still handled; a repeat on a fully broken browser is the
    // acceptable cost of keeping this bookkeeping invisible.
  }
}
