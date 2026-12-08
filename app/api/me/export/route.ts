import { connection } from "next/server";

import {
  createGameErrorResponse,
  createRateLimitErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import {
  buildAccountExport,
  buildExportFilename,
  EXPORT_BLITZ_RUNS_LIMIT,
  EXPORT_PAGE_SIZE,
  EXPORT_RESULTS_LIMIT,
} from "@/lib/api/me-export";
import { logServerError } from "@/lib/api/server-log";
import { requireUser, UnauthorizedError } from "@/lib/auth-session";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

// Exports are heavy reads; a handful per hour is plenty for self-service.
const exportRateLimiter = new DistributedRateLimiter("me-export", 5, 3_600_000);

type Row = Record<string, unknown>;

async function fetchPaginatedRows(
  maxRows: number,
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<{ data: Row[]; error: unknown }> {
  const collected: Row[] = [];
  for (let offset = 0; offset < maxRows; offset += EXPORT_PAGE_SIZE) {
    const to = Math.min(offset + EXPORT_PAGE_SIZE - 1, maxRows - 1);
    const { data, error } = await fetchPage(offset, to);
    if (error !== null) {
      return { data: [], error };
    }
    const batch = (data as Row[] | null) ?? [];
    collected.push(...batch);
    if (batch.length < EXPORT_PAGE_SIZE) {
      break;
    }
  }
  return { data: collected, error: null };
}

/**
 * GET /api/me/export (PRD §5.6, E6.3): a downloadable JSON archive of the
 * signed-in player's profile, stats, progress, results, blitz runs, and
 * achievements. Session-guarded against the authoritative database row
 * (never the cookie cache), rate-limited per user, and never cached.
 */
export async function GET(): Promise<Response> {
  return withGameRoute(() => handleGET(), "/api/me/export");
}

async function handleGET(): Promise<Response> {
  await connection();

  let session;
  try {
    session = await requireUser({ disableCookieCache: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return createGameErrorResponse("UNAUTHORIZED");
    }
    throw error;
  }

  const userId = session.user.id;
  const rateLimit = await exportRateLimiter.consume(`user:${userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const client = createSupabaseServiceRoleClient();

  const [
    profile,
    stats,
    progress,
    results,
    blitzRuns,
    achievements,
    achievementCatalog,
    completions,
    milestones,
  ] = await Promise.all([
    client.from("profiles").select("*").eq("id", userId).maybeSingle(),
    client.from("user_stats").select("*").eq("user_id", userId).maybeSingle(),
    client.from("game_progress").select("*").eq("user_id", userId),
    fetchPaginatedRows(EXPORT_RESULTS_LIMIT, (from, to) =>
      client
        .from("game_results")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .range(from, to),
    ),
    fetchPaginatedRows(EXPORT_BLITZ_RUNS_LIMIT, (from, to) =>
      client
        .from("blitz_runs")
        .select(
          "id, week_start, started_at, closed_at, status, score, max_combo, correct, wrong",
        )
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .range(from, to),
    ),
    client.from("user_achievements").select("*").eq("user_id", userId),
    client.from("achievements").select("key, title, description"),
    client.from("daily_challenge_completions").select("*").eq("user_id", userId),
    client.from("user_milestones").select("*").eq("user_id", userId),
  ]);

  const failed = [
    profile,
    stats,
    progress,
    results,
    blitzRuns,
    achievements,
    achievementCatalog,
    completions,
    milestones,
  ].find((result) => result.error !== null);

  if (failed?.error) {
    logServerError(
      { event: "account_export_query_failed", route: "/api/me/export" },
      failed.error,
    );
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const catalogByKey = new Map<string, { title?: unknown; description?: unknown }>();
  for (const row of (achievementCatalog.data as Row[] | null) ?? []) {
    if (typeof row.key === "string") {
      catalogByKey.set(row.key, row);
    }
  }

  const enrichedAchievements = ((achievements.data as Row[] | null) ?? []).map(
    (row) => {
      const key = typeof row.achievement_key === "string" ? row.achievement_key : "";
      const meta = catalogByKey.get(key);
      return meta ? { ...row, title: meta.title, description: meta.description } : row;
    },
  );

  const now = new Date();
  const archive = buildAccountExport({
    now,
    account: {
      id: userId,
      name: session.user.name,
      email: session.user.email,
      createdAt: session.user.createdAt,
    },
    profile: (profile.data as Row | null) ?? null,
    stats: (stats.data as Row | null) ?? null,
    gameProgress: (progress.data as Row[] | null) ?? [],
    gameResults: results.data,
    blitzRuns: blitzRuns.data,
    achievements: enrichedAchievements,
    dailyChallengeCompletions: (completions.data as Row[] | null) ?? [],
    milestones: (milestones.data as Row[] | null) ?? [],
  });

  return new Response(JSON.stringify(archive, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${buildExportFilename(now)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
