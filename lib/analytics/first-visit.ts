"use client";

const UTM_SOURCE_PATTERN = /^[a-zA-Z0-9._-]+$/;

/** Storage key holding the anonId that has already sent first_visit. */
export const FIRST_VISIT_STORAGE_KEY = "madarik:v1:first-visit";

/**
 * Session-scoped marker written strictly to sessionStorage when first_visit is
 * dispatched in the active tab session. A subsequent browser session has the
 * localStorage first-visit marker without this session marker, letting the PWA
 * banner detect returning visitors without writing an extra localStorage key.
 */
export const INITIAL_VISIT_SESSION_KEY = "madarik:v1:initial-visit-session";

export interface FirstVisitGateOptions {
  /** Defaults to browser localStorage; injectable for tests. */
  readonly getStorage?: () => Storage | undefined;
  /** Defaults to browser sessionStorage; injectable for tests. */
  readonly getSessionStorage?: () => Storage | undefined;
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

function defaultGetSessionStorage(): Storage | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/**
 * Extracts and validates `utm_source` from query parameters against the
 * non-PII analytics contract, returning undefined for missing or invalid tags.
 */
export function readFirstVisitUtmSource(search: string): string | undefined {
  if (!search) {
    return undefined;
  }

  try {
    const params = new URLSearchParams(search);
    const candidate = params.get("utm_source");
    if (candidate === null) {
      return undefined;
    }

    const trimmed = candidate.trim();
    return trimmed.length >= 1 &&
      trimmed.length <= 64 &&
      UTM_SOURCE_PATTERN.test(trimmed)
      ? trimmed
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * first_visit means one event per anonymous identity (PRD §5.5). The sent
 * marker lives outside the persisted store on purpose: the store persists
 * only the anonymous identity (PRD §6), so the same visitor is never re-fired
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
  {
    getStorage = defaultGetStorage,
    getSessionStorage = defaultGetSessionStorage,
  }: FirstVisitGateOptions = {},
): void {
  const storage = getStorage();
  if (storage !== undefined) {
    try {
      storage.setItem(FIRST_VISIT_STORAGE_KEY, anonId);
    } catch {
      // Keep analytics invisible even when storage writes fail.
    }
  }

  const sessionStorage = getSessionStorage();
  if (sessionStorage !== undefined) {
    try {
      sessionStorage.setItem(INITIAL_VISIT_SESSION_KEY, "1");
    } catch {
      // Ignore storage failure on non-essential session marker.
    }
  }
}

/** True when the visitor already recorded a prior visit outside this session. */
export function isReturningVisitor({
  getStorage = defaultGetStorage,
  getSessionStorage = defaultGetSessionStorage,
}: FirstVisitGateOptions = {}): boolean {
  const sentAnonId = readFirstVisitSentAnonId({ getStorage });
  if (sentAnonId === null) {
    return false;
  }

  const sessionStorage = getSessionStorage();
  if (sessionStorage === undefined) {
    return false;
  }

  try {
    return sessionStorage.getItem(INITIAL_VISIT_SESSION_KEY) !== "1";
  } catch {
    return false;
  }
}
