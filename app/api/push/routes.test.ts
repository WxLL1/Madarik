import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}
  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
    getServerEnv: vi.fn(),
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/env.server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env.server")>();
  return {
    ...actual,
    getServerEnv: mocks.getServerEnv,
  };
});

import { GET as getCronReminders } from "@/app/api/cron/push-reminders/route";
import {
  GET as getPushPreferences,
  PATCH as patchPushPreferences,
} from "@/app/api/push/preferences/route";
import { POST as subscribePush } from "@/app/api/push/subscribe/route";
import { POST as unsubscribePush } from "@/app/api/push/unsubscribe/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { pushPreferencesResponseSchema } from "@/lib/push/push-schemas";
import { encodeBase64Url } from "@/lib/push/web-push";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

function createJsonRequest(
  path: string,
  method: "POST" | "PATCH",
  body: unknown,
): Request {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function createVapidEnvKeys() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = privateKey.export({ format: "jwk" }) as {
    x: string;
    y: string;
    d: string;
  };
  const decodePad = (s: string) => {
    const n = s.replace(/-/g, "+").replace(/_/g, "/");
    return Buffer.from(
      n + (n.length % 4 === 0 ? "" : "=".repeat(4 - (n.length % 4))),
      "base64",
    );
  };
  const pub = Buffer.concat([Buffer.from([0x04]), decodePad(jwk.x), decodePad(jwk.y)]);
  return {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: encodeBase64Url(pub),
    VAPID_PRIVATE_KEY: jwk.d,
    VAPID_SUBJECT: "mailto:support@madarik.app",
    CRON_SECRET: "super-secret-cron-token-12345",
  };
}

const SAMPLE_PREFS = {
  hasSubscription: true,
  subscriptionCount: 1,
  preferredHour: 20,
  timezone: "Asia/Riyadh",
  dailyReminderEnabled: true,
  fridayBlitzEnabled: true,
  currentStreak: 4,
};

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-11T13:05:00.000Z")); // Friday 16:05 Asia/Riyadh
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getServerEnv.mockReturnValue(createVapidEnvKeys());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("/api/push and /api/cron/push-reminders routes", () => {
  it("guards user push routes with 401 UNAUTHORIZED for guests", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const r1 = await getPushPreferences();
    const r2 = await patchPushPreferences(
      createJsonRequest("/api/push/preferences", "PATCH", {
        preferredHour: 21,
        timezone: "Asia/Riyadh",
        dailyReminderEnabled: true,
        fridayBlitzEnabled: false,
      }),
    );
    const r3 = await subscribePush(
      createJsonRequest("/api/push/subscribe", "POST", {}),
    );
    const r4 = await unsubscribePush(
      createJsonRequest("/api/push/unsubscribe", "POST", {}),
    );

    for (const res of [r1, r2, r3, r4]) {
      expect(res.status).toBe(401);
      expect(gameErrorResponseSchema.parse(await res.json()).error.code).toBe(
        "UNAUTHORIZED",
      );
    }
  });

  it("returns 503 PUSH_UNCONFIGURED on subscribe when VAPID keys are absent", async () => {
    mocks.getServerEnv.mockReturnValue({});
    const res = await subscribePush(
      createJsonRequest("/api/push/subscribe", "POST", {
        endpoint: "https://fcm.googleapis.com/fcm/send/token-1",
        keys: { p256dh: "A".repeat(40), auth: "B".repeat(20) },
        preferredHour: 20,
        timezone: "Asia/Riyadh",
        dailyReminderEnabled: true,
        fridayBlitzEnabled: true,
      }),
    );

    expect(res.status).toBe(503);
    expect(gameErrorResponseSchema.parse(await res.json()).error.code).toBe(
      "PUSH_UNCONFIGURED",
    );
  });

  it("subscribes, updates preferences, and unsubscribes via server RPCs", async () => {
    const db = createSupabaseClientMock();
    db.rpc
      .mockResolvedValueOnce({ data: SAMPLE_PREFS, error: null })
      .mockResolvedValueOnce({
        data: { ...SAMPLE_PREFS, preferredHour: 19, fridayBlitzEnabled: false },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { removedCount: 1, remainingCount: 0 },
        error: null,
      });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(db.client);

    const subRes = await subscribePush(
      createJsonRequest("/api/push/subscribe", "POST", {
        endpoint: "https://fcm.googleapis.com/fcm/send/token-abc",
        keys: { p256dh: "A".repeat(40), auth: "B".repeat(20) },
        preferredHour: 20,
        timezone: "Asia/Riyadh",
        dailyReminderEnabled: true,
        fridayBlitzEnabled: true,
      }),
    );
    expect(subRes.status).toBe(200);
    expect(pushPreferencesResponseSchema.parse(await subRes.json())).toEqual(
      SAMPLE_PREFS,
    );

    const patchRes = await patchPushPreferences(
      createJsonRequest("/api/push/preferences", "PATCH", {
        preferredHour: 19,
        timezone: "Asia/Riyadh",
        dailyReminderEnabled: true,
        fridayBlitzEnabled: false,
      }),
    );
    expect(patchRes.status).toBe(200);
    expect(
      pushPreferencesResponseSchema.parse(await patchRes.json()).preferredHour,
    ).toBe(19);

    const unsubRes = await unsubscribePush(
      createJsonRequest("/api/push/unsubscribe", "POST", {
        endpoint: "https://fcm.googleapis.com/fcm/send/token-abc",
      }),
    );
    expect(unsubRes.status).toBe(200);
    expect(await unsubRes.json()).toEqual({ removedCount: 1, remainingCount: 0 });
  });

  it("authenticates cron bearer secret with timingSafeEqual and records outcomes", async () => {
    const badAuth = await getCronReminders(
      new Request("http://localhost/api/cron/push-reminders", {
        headers: { authorization: "Bearer wrong-token" },
      }),
    );
    expect(badAuth.status).toBe(401);

    const { createECDH } = await import("node:crypto");
    const sub1 = createECDH("prime256v1");
    sub1.generateKeys();
    const sub2 = createECDH("prime256v1");
    sub2.generateKeys();
    const authB64 = encodeBase64Url(Buffer.alloc(16, 7));

    const db = createSupabaseClientMock();
    db.rpc
      .mockResolvedValueOnce({
        data: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            endpoint: "https://fcm.googleapis.com/fcm/send/ok-sub",
            p256dh: encodeBase64Url(sub1.getPublicKey()),
            auth: authB64,
            kind: "friday_blitz",
            currentStreak: 5,
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            endpoint: "https://fcm.googleapis.com/fcm/send/gone-sub",
            p256dh: encodeBase64Url(sub2.getPublicKey()),
            auth: authB64,
            kind: "daily_reminder",
            currentStreak: 2,
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: { updated: 1, deleted: 1 },
        error: null,
      });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(db.client);

    const fetchStub = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("gone-sub")) {
        return new Response(null, { status: 410 });
      }
      return new Response(null, { status: 201 });
    });
    vi.stubGlobal("fetch", fetchStub);

    const okRes = await getCronReminders(
      new Request("http://localhost/api/cron/push-reminders", {
        headers: { authorization: "Bearer super-secret-cron-token-12345" },
      }),
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json).toEqual({
      skipped: false,
      platformDay: "2026-12-11",
      riyadhHour: 16,
      isFriday: true,
      totalDue: 2,
      sent: 1,
      gone: 1,
      failed: 0,
    });
    expect(db.rpc).toHaveBeenNthCalledWith(1, "get_due_push_reminders", {
      p_riyadh_date: "2026-12-11",
      p_riyadh_hour: 16,
      p_is_friday: true,
      p_limit: 200,
    });
    expect(db.rpc).toHaveBeenNthCalledWith(2, "record_push_delivery_outcomes", {
      p_outcomes: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          status: "sent",
          kind: "friday_blitz",
          platformDay: "2026-12-11",
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          status: "gone",
          kind: "daily_reminder",
          platformDay: "2026-12-11",
        },
      ],
    });
  });
});
