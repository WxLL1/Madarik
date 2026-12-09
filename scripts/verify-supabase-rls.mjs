const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const anonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !anonKey) {
  throw new Error(
    "Set SUPABASE_URL and SUPABASE_ANON_KEY before running the RLS verification.",
  );
}

assertAnonKey(anonKey);

// Every table must deny anonymous reads and writes. RLS deny-by-default is the
// first boundary; revoked table privileges are the second (42501 from either
// layer means the API keys cannot reach the data).
const tables = [
  "puzzles",
  "events",
  "user",
  "session",
  "account",
  "verification",
  "rateLimit",
  "profiles",
  "user_stats",
  "game_progress",
  "game_results",
  "daily_challenge_completions",
  "user_milestones",
  "achievements",
  "user_achievements",
  "sudoku_puzzles",
  "logic_puzzles",
  "blitz_questions",
  "blitz_runs",
  "daily_drafts",
  "daily_bundles",
  "api_rate_limits",
  "consumed_session_nonces",
  "friend_challenges",
  "leagues",
  "league_members",
  "push_subscriptions",
];

for (const table of tables) {
  await expectDenied(`${table} reads`, `${table}?select=*`);
  await expectDenied(`${table} inserts`, table, {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({}),
  });
}

// The progression functions are server-side only (PRD §7): EXECUTE is revoked
// from the API roles, so PostgREST hides the rpc endpoints from the anon key
// entirely (PGRST202) or rejects the call (42501). A 2xx here would mean the
// atomic progression path is publicly callable.
const progressionFunctions = [
  "record_game_result",
  "record_blitz_answer",
  "close_blitz_run",
  "get_leaderboard",
  "get_leaderboards_me",
  "import_local_progress",
  "draw_blitz_questions",
  "get_logic_catalog",
  "get_me_summary",
  "get_word_connections_next",
  "get_sudoku_solves",
  "get_daily_state",
  "get_blitz_state",
  "get_daily_logic_candidates",
  "get_nback_state",
  "start_blitz_run",
  "get_or_pin_daily_logic",
  "check_rate_limit",
  "claim_session_nonce",
  "release_session_nonce",
  "upsert_daily_draft",
  "get_user_solved_puzzle_ids",
  "cleanup_expired_retention_rows",
  "create_friend_challenge",
  "get_friend_challenge",
  "get_blitz_questions_by_ids",
  "start_blitz_duel_run",
  "cleanup_expired_friend_challenges",
  "create_private_league",
  "join_private_league",
  "leave_private_league",
  "get_user_leagues",
  "get_league_leaderboards",
  "get_push_preferences",
  "upsert_push_subscription",
  "update_push_preferences",
  "delete_push_subscription",
  "get_due_push_reminders",
  "record_push_delivery_outcomes",
];

for (const fn of progressionFunctions) {
  await expectRpcDenied(`${fn} rpc`, fn);
}

console.log(
  `RLS verification passed: the anon key cannot read or insert data in any of the ${tables.length} tables, and cannot execute any of the ${progressionFunctions.length} progression functions.`,
);

async function expectRpcDenied(label, fn) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });

  const body = await response.json().catch(() => null);
  const hidden = response.status === 404 && body?.code === "PGRST202";
  const permissionDenied =
    (response.status === 401 || response.status === 403) &&
    (body?.code === "42501" || body?.code === "PGRST202");

  if (!hidden && !permissionDenied) {
    throw new Error(
      `${label}: expected the rpc to be hidden (PGRST202) or denied (42501), received ${response.status}. ${JSON.stringify(body)}`,
    );
  }

  console.log(`PASS: ${label} denied with HTTP ${response.status}.`);
}

async function expectDenied(label, path, init = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  const body = await response.json().catch(() => null);
  const permissionDenied =
    (response.status === 401 || response.status === 403) && body?.code === "42501";

  if (!permissionDenied) {
    throw new Error(
      `${label}: expected PostgreSQL error 42501 with HTTP 401 or 403, received ${response.status}. ${JSON.stringify(body)}`,
    );
  }

  console.log(
    `PASS: ${label} denied with HTTP ${response.status} and PostgreSQL error 42501.`,
  );
}

function assertAnonKey(key) {
  const parts = key.split(".");

  // New publishable keys are not JWTs. Other non-JWT secrets are rejected so
  // this check cannot accidentally send a service key or accept an invalid key.
  if (parts.length !== 3) {
    if (key.startsWith("sb_publishable_")) {
      return;
    }

    throw new Error(
      "SUPABASE_ANON_KEY must be a legacy anon JWT or an sb_publishable_ key.",
    );
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("SUPABASE_ANON_KEY contains an invalid JWT payload.");
  }

  if (payload.role !== "anon") {
    throw new Error(
      `SUPABASE_ANON_KEY must have the anon role; received ${String(payload.role)}.`,
    );
  }
}
