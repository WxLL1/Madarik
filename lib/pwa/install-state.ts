export const PWA_INSTALL_DISMISSED_KEY = "madarik:pwa-install-dismissed";
export const PWA_INSTALL_ENGAGED_KEY = "madarik:pwa-engaged";
export const PWA_GAME_COMPLETED_SESSION_KEY = "madarik:v1:game-completed-session";

/** Cooldown duration (7 days) before gently re-offering installation after X dismiss. */
export const PWA_INSTALL_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1_000;

export type PwaPlatform =
  | "standalone"
  | "android-prompt"
  | "ios-safari"
  | "ios-browser"
  | "android-manual"
  | "unsupported";

export interface DetectPwaPlatformInput {
  readonly userAgent: string;
  readonly isStandalone: boolean;
  readonly hasInstallPrompt: boolean;
  readonly maxTouchPoints?: number;
}

const IOS_DEVICE_PATTERN = /iPad|iPhone|iPod/i;
const IOS_NON_SAFARI_PATTERN = /(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/i;
const MOBILE_ANDROID_PATTERN = /Android|Mobile/i;

export function detectPwaPlatform({
  userAgent,
  isStandalone,
  hasInstallPrompt,
  maxTouchPoints = 0,
}: DetectPwaPlatformInput): PwaPlatform {
  if (isStandalone) {
    return "standalone";
  }

  if (hasInstallPrompt) {
    return "android-prompt";
  }

  const isIosTouchDevice =
    IOS_DEVICE_PATTERN.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);

  if (isIosTouchDevice) {
    return IOS_NON_SAFARI_PATTERN.test(userAgent) ? "ios-browser" : "ios-safari";
  }

  if (MOBILE_ANDROID_PATTERN.test(userAgent)) {
    return "android-manual";
  }

  return "unsupported";
}

/**
 * Returns true while within the 7-day dismissal cooldown window. Legacy `"1"`
 * entries or expired/corrupted values clear cleanly so re-prompting works.
 */
export function readInstallDismissed(
  storage: Pick<Storage, "getItem"> | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!storage) {
    return false;
  }

  try {
    const raw = storage.getItem(PWA_INSTALL_DISMISSED_KEY);
    if (raw === null) {
      return false;
    }

    const dismissedAtMs = Number(raw);
    if (!Number.isFinite(dismissedAtMs) || dismissedAtMs <= 1) {
      return false;
    }

    return nowMs - dismissedAtMs < PWA_INSTALL_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function writeInstallDismissed(
  storage: Pick<Storage, "setItem"> | undefined,
  nowMs: number = Date.now(),
): void {
  if (!storage) {
    return;
  }

  try {
    storage.setItem(PWA_INSTALL_DISMISSED_KEY, String(Math.trunc(nowMs)));
  } catch {
    // Ignore storage quota or private-browsing write errors.
  }
}

export function safeGetLocalStorage(): Storage | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function safeGetSessionStorage(): Storage | undefined {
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
 * Records that the visitor completed at least one game so the non-disruptive
 * PWA install banner may appear after engagement without writing keys on first load.
 */
export function markPwaGameCompleted(options?: {
  readonly getLocalStorage?: () => Storage | undefined;
  readonly getSessionStorage?: () => Storage | undefined;
}): void {
  const local = (options?.getLocalStorage ?? safeGetLocalStorage)();
  if (local !== undefined) {
    try {
      local.setItem(PWA_INSTALL_ENGAGED_KEY, "1");
    } catch {
      // Ignore quota / security errors.
    }
  }

  const session = (options?.getSessionStorage ?? safeGetSessionStorage)();
  if (session !== undefined) {
    try {
      session.setItem(PWA_GAME_COMPLETED_SESSION_KEY, "1");
    } catch {
      // Ignore quota / security errors.
    }
  }
}

export function hasCompletedPwaEngagement(options?: {
  readonly getLocalStorage?: () => Storage | undefined;
  readonly getSessionStorage?: () => Storage | undefined;
}): boolean {
  const local = (options?.getLocalStorage ?? safeGetLocalStorage)();
  if (local !== undefined) {
    try {
      if (local.getItem(PWA_INSTALL_ENGAGED_KEY) === "1") {
        return true;
      }
    } catch {
      // Ignore security errors.
    }
  }

  const session = (options?.getSessionStorage ?? safeGetSessionStorage)();
  if (session !== undefined) {
    try {
      if (session.getItem(PWA_GAME_COMPLETED_SESSION_KEY) === "1") {
        return true;
      }
    } catch {
      // Ignore security errors.
    }
  }

  return false;
}
