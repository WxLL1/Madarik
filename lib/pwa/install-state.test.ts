import { describe, expect, it } from "vitest";

import {
  PWA_INSTALL_COOLDOWN_MS,
  PWA_INSTALL_DISMISSED_KEY,
  detectPwaPlatform,
  hasCompletedPwaEngagement,
  markPwaGameCompleted,
  readInstallDismissed,
  writeInstallDismissed,
} from "./install-state";

describe("detectPwaPlatform", () => {
  it("prioritizes standalone mode over everything else", () => {
    expect(
      detectPwaPlatform({
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)",
        isStandalone: true,
        hasInstallPrompt: true,
      }),
    ).toBe("standalone");
  });

  it("returns android-prompt when beforeinstallprompt is available", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
        isStandalone: false,
        hasInstallPrompt: true,
      }),
    ).toBe("android-prompt");
  });

  it("returns android-manual on Android mobile before or without install prompt", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
        isStandalone: false,
        hasInstallPrompt: false,
      }),
    ).toBe("android-manual");
  });

  it("distinguishes iPhone Safari from third-party iOS browsers", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
        isStandalone: false,
        hasInstallPrompt: false,
      }),
    ).toBe("ios-safari");

    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1",
        isStandalone: false,
        hasInstallPrompt: false,
      }),
    ).toBe("ios-browser");
  });

  it("detects iPadOS desktop-UA Safari using maxTouchPoints and keeps desktop unsupported", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
        isStandalone: false,
        hasInstallPrompt: false,
        maxTouchPoints: 5,
      }),
    ).toBe("ios-safari");

    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        isStandalone: false,
        hasInstallPrompt: false,
      }),
    ).toBe("unsupported");
  });
});

describe("install dismissal storage helpers", () => {
  it("reads and writes a timestamp dismissal with 7-day cooldown recovery", () => {
    const map = new Map<string, string>();
    const storage: Pick<Storage, "getItem" | "setItem"> = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
    };
    const t0 = 1_796_731_200_000;

    expect(readInstallDismissed(storage, t0)).toBe(false);
    writeInstallDismissed(storage, t0);
    expect(map.get(PWA_INSTALL_DISMISSED_KEY)).toBe(String(t0));
    expect(readInstallDismissed(storage, t0 + 1_000)).toBe(true);
    expect(readInstallDismissed(storage, t0 + PWA_INSTALL_COOLDOWN_MS - 1)).toBe(true);
    expect(readInstallDismissed(storage, t0 + PWA_INSTALL_COOLDOWN_MS)).toBe(false);

    // Legacy permanent "1" marker no longer permanently suppresses the prompt
    map.set(PWA_INSTALL_DISMISSED_KEY, "1");
    expect(readInstallDismissed(storage, t0)).toBe(false);
  });

  it("tracks completed game engagement safely across storage", () => {
    const localMap = new Map<string, string>();
    const sessionMap = new Map<string, string>();
    const mk = (m: Map<string, string>) =>
      ({
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => {
          m.set(k, v);
        },
      }) as Storage;

    expect(
      hasCompletedPwaEngagement({
        getLocalStorage: () => mk(localMap),
        getSessionStorage: () => mk(sessionMap),
      }),
    ).toBe(false);

    markPwaGameCompleted({
      getLocalStorage: () => mk(localMap),
      getSessionStorage: () => mk(sessionMap),
    });

    expect(
      hasCompletedPwaEngagement({
        getLocalStorage: () => mk(localMap),
        getSessionStorage: () => mk(sessionMap),
      }),
    ).toBe(true);
  });

  it("handles broken or missing storage without throwing", () => {
    const throwingStorage: Pick<Storage, "getItem" | "setItem"> = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    expect(readInstallDismissed(undefined)).toBe(false);
    expect(readInstallDismissed(throwingStorage)).toBe(false);
    expect(() => writeInstallDismissed(undefined)).not.toThrow();
    expect(() => writeInstallDismissed(throwingStorage)).not.toThrow();
  });
});
