import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { getServerEnv } from "@/lib/env.server";
import { getRiyadhHour, getRiyadhToday, getWeekday } from "@/lib/game/riyadh-date";
import {
  buildPushNotificationPayload,
  duePushRemindersListSchema,
} from "@/lib/push/push-schemas";
import { sendWebPushNotification, type PushSendOutcome } from "@/lib/push/web-push";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const PUSH_SEND_BATCH_SIZE = 10;

function isAuthorizedCronRequest(authHeader: string | null, expectedSecret: string): boolean {
  if (authHeader === null || !authHeader.startsWith("Bearer ")) {
    return false;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (token.length === 0) {
    return false;
  }

  const actualDigest = createHash("sha256").update(token, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expectedSecret, "utf8").digest();
  return timingSafeEqual(actualDigest, expectedDigest);
}

/**
 * GET /api/cron/push-reminders — hourly Vercel Cron job sending concise MSA
 * Web Push reminders only to opted-in users who have not logged a result on the
 * current Riyadh day, plus Friday Speed Blitz kickoff reminders.
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request), "/api/cron/push-reminders");
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const env = getServerEnv();
  if (!env.CRON_SECRET) {
    return createGameErrorResponse("PUSH_UNCONFIGURED");
  }

  if (!isAuthorizedCronRequest(request.headers.get("authorization"), env.CRON_SECRET)) {
    return createGameErrorResponse("UNAUTHORIZED");
  }

  if (!env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return createGameSuccessResponse({
      skipped: true,
      reason: "VAPID_UNCONFIGURED",
    });
  }

  const vapid = {
    publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT ?? "mailto:support@madarik.app",
  };

  const now = new Date();
  const platformDay = getRiyadhToday(now);
  const riyadhHour = getRiyadhHour(now);
  const isFriday = getWeekday(platformDay) === 5;

  const client = createSupabaseServiceRoleClient();
  const { data: dueRaw, error: dueError } = await client.rpc(
    "get_due_push_reminders",
    {
      p_riyadh_date: platformDay,
      p_riyadh_hour: riyadhHour,
      p_is_friday: isFriday,
      p_limit: 200,
    },
  );

  if (dueError) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const dueParsed = duePushRemindersListSchema.safeParse(dueRaw);
  if (!dueParsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const dueList = dueParsed.data;
  const outcomes: Array<{
    readonly id: string;
    readonly status: PushSendOutcome;
    readonly kind: "daily_reminder" | "friday_blitz";
    readonly platformDay: string;
  }> = [];

  for (let i = 0; i < dueList.length; i += PUSH_SEND_BATCH_SIZE) {
    const chunk = dueList.slice(i, i + PUSH_SEND_BATCH_SIZE);
    const chunkOutcomes = await Promise.all(
      chunk.map(async (item) => {
        const message = buildPushNotificationPayload({
          kind: item.kind,
          currentStreak: item.currentStreak,
          platformDay,
        });
        const res = await sendWebPushNotification(
          {
            endpoint: item.endpoint,
            p256dh: item.p256dh,
            auth: item.auth,
          },
          message,
          vapid,
          { nowMs: now.getTime() },
        );
        return {
          id: item.id,
          status: res.status,
          kind: item.kind,
          platformDay,
        };
      }),
    );
    outcomes.push(...chunkOutcomes);
  }

  if (outcomes.length > 0) {
    await client.rpc("record_push_delivery_outcomes", {
      p_outcomes: outcomes,
    });
  }

  let sent = 0;
  let gone = 0;
  let failed = 0;
  for (const item of outcomes) {
    if (item.status === "sent") {
      sent += 1;
    } else if (item.status === "gone") {
      gone += 1;
    } else {
      failed += 1;
    }
  }

  return createGameSuccessResponse({
    skipped: false,
    platformDay,
    riyadhHour,
    isFriday,
    totalDue: dueList.length,
    sent,
    gone,
    failed,
  });
}
