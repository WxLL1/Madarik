"use client";

import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import type { MeResponse } from "@/lib/api/me";
import { resolveBrowserTimezone } from "@/lib/auth-forms";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/query-keys";

const saveProfileResponseSchema = z.strictObject({
  profile: z.strictObject({
    displayName: z.string().nullable(),
    timezone: z.string(),
  }),
});

export type SaveProfileResult =
  | { ok: true; profile: { displayName: string | null; timezone: string } }
  | { ok: false; message: string };

/**
 * Persists the signed-in user's site display name (and browser IANA timezone)
 * through `POST /api/profile`, then keeps any cached `/api/me` queries fresh.
 */
export async function saveProfileDisplayName(
  displayName: string,
  queryClient: QueryClient,
): Promise<SaveProfileResult> {
  try {
    const response = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        displayName,
        timezone: resolveBrowserTimezone(),
      }),
    });

    const json: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const errorParsed = gameErrorResponseSchema.safeParse(json);
      return {
        ok: false,
        message: errorParsed.success
          ? errorParsed.data.error.message
          : "تعذّر حفظ الاسم الظاهر. أعد المحاولة بعد قليل.",
      };
    }

    const parsed = saveProfileResponseSchema.safeParse(json);
    if (!parsed.success) {
      return {
        ok: false,
        message: "استجابة غير متوقعة من الخادم. أعد المحاولة.",
      };
    }

    queryClient.setQueriesData<MeResponse>({ queryKey: [ME_QUERY_KEY] }, (previous) =>
      previous
        ? {
            ...previous,
            profile: parsed.data.profile,
          }
        : previous,
    );
    await queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
    await queryClient.invalidateQueries({ queryKey: [LEADERBOARDS_QUERY_KEY] });

    return { ok: true, profile: parsed.data.profile };
  } catch {
    return {
      ok: false,
      message: "تعذّر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.",
    };
  }
}
