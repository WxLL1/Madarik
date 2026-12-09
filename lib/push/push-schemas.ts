import { z } from "zod";

import { formatArabicCountParts } from "@/lib/arabic-format";
import { isValidIanaTimezone } from "@/lib/auth-forms";

export const PUSH_MAX_SUBSCRIPTIONS_PER_USER = 5;

const PRIVATE_OR_LOCAL_IPV4_PATTERN =
  /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/**
 * SSRF defense-in-depth for browser-submitted Web Push endpoints: permits only
 * public HTTPS origins and rejects loopback, link-local, or private addresses.
 */
export function isSafePushEndpointUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  if (parsed.username !== "" || parsed.password !== "") {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isIpv6Literal = host.includes(":");
  if (
    host === "" ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (isIpv6Literal &&
      (host === "::1" ||
        host === "::" ||
        host.startsWith("fe80:") ||
        host.startsWith("fc") ||
        host.startsWith("fd"))) ||
    PRIVATE_OR_LOCAL_IPV4_PATTERN.test(host)
  ) {
    return false;
  }

  return true;
}

export const pushHourSchema = z.number().int().min(0).max(23);

export const pushTimezoneSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .refine((value) => isValidIanaTimezone(value), {
    message: "المنطقة الزمنية غير صالحة.",
  });

export const pushEndpointSchema = z
  .string()
  .trim()
  .min(12)
  .max(2000)
  .refine((value) => isSafePushEndpointUrl(value), {
    message: "رابط خدمة التنبيهات غير صالح أو غير مدعوم.",
  });

export const subscribePushRequestSchema = z.strictObject({
  endpoint: pushEndpointSchema,
  keys: z.strictObject({
    p256dh: z.string().trim().min(16).max(512),
    auth: z.string().trim().min(8).max(256),
  }),
  preferredHour: pushHourSchema,
  timezone: pushTimezoneSchema,
  dailyReminderEnabled: z.boolean(),
  fridayBlitzEnabled: z.boolean(),
});

export const updatePushPreferencesRequestSchema = z.strictObject({
  preferredHour: pushHourSchema,
  timezone: pushTimezoneSchema,
  dailyReminderEnabled: z.boolean(),
  fridayBlitzEnabled: z.boolean(),
});

export const unsubscribePushRequestSchema = z.strictObject({
  endpoint: pushEndpointSchema.optional(),
});

export const pushPreferencesResponseSchema = z.strictObject({
  hasSubscription: z.boolean(),
  subscriptionCount: z.number().int().min(0),
  preferredHour: pushHourSchema,
  timezone: z.string().min(3).max(64),
  dailyReminderEnabled: z.boolean(),
  fridayBlitzEnabled: z.boolean(),
  currentStreak: z.number().int().min(0),
});
export type PushPreferencesResponse = z.infer<
  typeof pushPreferencesResponseSchema
>;

export const duePushReminderRowSchema = z.strictObject({
  id: z.uuid(),
  endpoint: z.string().min(12).max(2000),
  p256dh: z.string().min(16).max(512),
  auth: z.string().min(8).max(256),
  kind: z.enum(["daily_reminder", "friday_blitz"]),
  currentStreak: z.number().int().min(0),
});
export type DuePushReminderRow = z.infer<typeof duePushReminderRowSchema>;

export const duePushRemindersListSchema = z.array(duePushReminderRowSchema);

export interface PushNotificationPayload {
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly tag: string;
}

/**
 * Concise Modern Standard Arabic push notification messages strictly describing
 * in-game availability and streaks (zero health/cognitive claims).
 */
export function buildPushNotificationPayload(input: {
  readonly kind: "daily_reminder" | "friday_blitz";
  readonly currentStreak: number;
  readonly platformDay: string;
}): PushNotificationPayload {
  if (input.kind === "friday_blitz") {
    return {
      title: "انطلق تحدّي الجمعة السريع!",
      body: "جولة 90 ثانية ولوحة الصدارة الأسبوعية بانتظارك الآن في مدارك.",
      url: "/speed-blitz",
      tag: `friday-blitz-${input.platformDay}`,
    };
  }

  if (input.currentStreak >= 3) {
    const streakParts = formatArabicCountParts(input.currentStreak, "day", {
      oblique: true,
    });
    const streakText =
      streakParts.numberText !== null
        ? `${streakParts.numberText} ${streakParts.label}`
        : streakParts.label;
    return {
      title: "حافظ على سلسلتك في مدارك",
      body: `لديك سلسلة متواصلة من ${streakText} — لغز اليوم جاهز الآن.`,
      url: "/daily",
      tag: `daily-${input.platformDay}`,
    };
  }

  return {
    title: "لغز اليوم جاهز في مدارك",
    body: "خض جولة اليوم في التحدّيات الستة واحفظ نتيجتك في حسابك.",
    url: "/daily",
    tag: `daily-${input.platformDay}`,
  };
}
