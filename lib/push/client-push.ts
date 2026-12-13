"use client";

import { isValidIanaTimezone } from "@/lib/auth-forms";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  GamePostError,
  getGamePostMessage,
  postGameJson,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import {
  pushPreferencesResponseSchema,
  type PushPreferencesResponse,
} from "@/lib/push/push-schemas";

const PUSH_PROMPT_DISMISSED_KEY = "madarik:push-prompt-dismissed:v1";

export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const normalized = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padding =
    normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + padding);
  const buffer = new ArrayBuffer(binary.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    output[i] = binary.charCodeAt(i);
  }
  return output;
}

export function isBrowserWebPushSupported(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return (
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  );
}

export function getBrowserPushPermission(): NotificationPermission | "unsupported" {
  if (!isBrowserWebPushSupported()) {
    return "unsupported";
  }
  return Notification.permission;
}

export function resolveBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof resolved === "string" && isValidIanaTimezone(resolved)) {
      return resolved;
    }
  } catch {
    // Fall back safely to Asia/Riyadh.
  }
  return "Asia/Riyadh";
}

export function formatArabicPushHour(hour: number): {
  readonly numberText: string;
  readonly suffix: string;
} {
  const safeHour = Math.max(0, Math.min(23, Math.floor(hour)));
  if (safeHour === 0) {
    return { numberText: "12:00", suffix: "منتصف الليل" };
  }
  if (safeHour < 12) {
    return { numberText: `${safeHour}:00`, suffix: "صباحًا" };
  }
  if (safeHour === 12) {
    return { numberText: "12:00", suffix: "ظهرًا" };
  }
  return { numberText: `${safeHour - 12}:00`, suffix: "مساءً" };
}

export function readPushPromptDismissed(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(PUSH_PROMPT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writePushPromptDismissed(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(PUSH_PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore storage quota or restricted private mode errors.
  }
}

export async function fetchPushPreferences(): Promise<PushPreferencesResponse> {
  let response: Response;
  try {
    response = await fetch("/api/push/preferences", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new GamePostError("NETWORK_ERROR", getGamePostMessage("NETWORK_ERROR"));
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GamePostError("INTERNAL_ERROR", getGamePostMessage("INTERNAL_ERROR"));
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: GamePostErrorCode = parsedError.success
      ? parsedError.data.error.code
      : "INTERNAL_ERROR";
    throw new GamePostError(code, getGamePostMessage(code));
  }

  const parsed = pushPreferencesResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new GamePostError("INTERNAL_ERROR", getGamePostMessage("INTERNAL_ERROR"));
  }

  return parsed.data;
}

export async function updatePushPreferencesRequest(input: {
  readonly preferredHour: number;
  readonly timezone: string;
  readonly dailyReminderEnabled: boolean;
  readonly fridayBlitzEnabled: boolean;
}): Promise<PushPreferencesResponse> {
  let response: Response;
  try {
    response = await fetch("/api/push/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(input),
    });
  } catch {
    throw new GamePostError("NETWORK_ERROR", getGamePostMessage("NETWORK_ERROR"));
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GamePostError("INTERNAL_ERROR", getGamePostMessage("INTERNAL_ERROR"));
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: GamePostErrorCode = parsedError.success
      ? parsedError.data.error.code
      : "INTERNAL_ERROR";
    throw new GamePostError(code, getGamePostMessage(code));
  }

  const parsed = pushPreferencesResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new GamePostError("INTERNAL_ERROR", getGamePostMessage("INTERNAL_ERROR"));
  }

  return parsed.data;
}

async function resolvePushRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) {
    if (existing.active) {
      return existing;
    }
    return await navigator.serviceWorker.ready;
  }

  await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  return await navigator.serviceWorker.ready;
}

export async function subscribeBrowserPush(input: {
  readonly vapidPublicKey: string;
  readonly preferredHour: number;
  readonly timezone: string;
  readonly dailyReminderEnabled: boolean;
  readonly fridayBlitzEnabled: boolean;
}): Promise<
  | { readonly ok: true; readonly preferences: PushPreferencesResponse }
  | {
      readonly ok: false;
      readonly reason: "unsupported" | "denied" | "error";
      readonly message: string;
    }
> {
  if (!isBrowserWebPushSupported()) {
    return {
      ok: false,
      reason: "unsupported",
      message: "هذا المتصفح لا يدعم إشعارات الويب حاليًا.",
    };
  }

  try {
    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();

    if (permission !== "granted") {
      return {
        ok: false,
        reason: "denied",
        message: "لم يُمنح إذن التنبيهات. يمكنك تفعيله من إعدادات المتصفح.",
      };
    }

    const registration = await resolvePushRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (subscription === null) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(input.vapidPublicKey),
      });
    }

    const json = subscription.toJSON();
    const endpoint = json.endpoint ?? subscription.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      return {
        ok: false,
        reason: "error",
        message: "تعذّر الحصول على مفاتيح الاشتراك من المتصفح.",
      };
    }

    const preferences = await postGameJson(
      "/api/push/subscribe",
      {
        endpoint,
        keys: { p256dh, auth },
        preferredHour: input.preferredHour,
        timezone: input.timezone,
        dailyReminderEnabled: input.dailyReminderEnabled,
        fridayBlitzEnabled: input.fridayBlitzEnabled,
      },
      pushPreferencesResponseSchema,
    );

    return { ok: true, preferences };
  } catch (error) {
    const message =
      error instanceof GamePostError
        ? getGamePostMessage(error.code)
        : "تعذّر تفعيل التنبيهات الآن. حاول مرة أخرى.";
    return { ok: false, reason: "error", message };
  }
}

export async function unsubscribeBrowserPush(): Promise<void> {
  let endpoint: string | undefined;

  if (isBrowserWebPushSupported()) {
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = registration
        ? await registration.pushManager.getSubscription()
        : null;
      if (subscription) {
        endpoint = subscription.endpoint;
        await subscription.unsubscribe();
      }
    } catch {
      // Proceed to remove server record cleanly even if browser unsubscribe fails.
    }
  }

  await fetch("/api/push/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(endpoint ? { endpoint } : {}),
  });
}
