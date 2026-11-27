"use client";

/** Storage key holding the anonId that has already sent first_visit. */
export const FIRST_VISIT_STORAGE_KEY = "madarik:v1:first-visit";

export interface FirstVisitGateOptions {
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
 * first_visit means one event per anonymous identity (PRD §5.5). The sent
 * marker lives outside the persisted store on purpose: the store's reset()
 * clears progress but keeps the identity — the same visitor, never re-fired —
 * while clearing site data discards both, generates a new anonId, and the
 * next arrival is honestly a first one again.
 */
export function shouldSendFirstVisit(
  sentAnonId: string | null,
  anonId: string,
): boolean {
  return sentAnonId !== anonId;
}

/** Any storage failure reads as "never sent"; the caller then re-fires once. */
export function readFirstVisitSentAnonId({
  getStorage = defaultGetStorage,
}: FirstVisitGateOptions = {}): string | null {
  const storage = getStorage();
  if (storage === undefined) {
    return null;
  }

  try {
    return storage.getItem(FIRST_VISIT_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Analytics must never break or delay the page: a failed write is swallowed. */
export function markFirstVisitSent(
  anonId: string,
  { getStorage = defaultGetStorage }: FirstVisitGateOptions = {},
): void {
  const storage = getStorage();
  if (storage === undefined) {
    return;
  }

  try {
    storage.setItem(FIRST_VISIT_STORAGE_KEY, anonId);
  } catch {
    // The event was still attempted; a repeat on a fully broken browser is
    // the acceptable cost of keeping analytics invisible.
  }
}
