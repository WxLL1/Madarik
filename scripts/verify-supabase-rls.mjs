import { existsSync } from "node:fs";
import pg from "pg";

if (
  (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) &&
  existsSync(".env.local") &&
  typeof process.loadEnvFile === "function"
) {
  process.loadEnvFile(".env.local");
}

const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const anonKey = process.env.SUPABASE_ANON_KEY;
const authenticatedJwt = process.env.SUPABASE_AUTHENTICATED_JWT?.trim() || null;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL?.trim() || null;

if (!supabaseUrl || !anonKey) {
  throw new Error(
    "Set SUPABASE_URL and SUPABASE_ANON_KEY before running the RLS verification.",
  );
}

assertAnonKey(anonKey);
if (authenticatedJwt) {
  assertAuthenticatedJwt(authenticatedJwt);
}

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
  await expectDenied(`anon ${table} reads`, `${table}?select=*`);
  await expectDenied(`anon ${table} inserts`, table, {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({}),
  });
  await expectDenied(`anon ${table} updates`, table, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({}),
  });
  await expectDenied(`anon ${table} deletes`, `${table}?ctid=not.is.null`, {
    method: "DELETE",
    headers: { Prefer: "return=minimal" },
  });
}

if (authenticatedJwt) {
  for (const table of tables) {
    await expectDenied(
      `authenticated ${table} reads`,
      `${table}?select=*`,
      {},
      authenticatedJwt,
    );
    await expectDenied(
      `authenticated ${table} inserts`,
      table,
      {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({}),
      },
      authenticatedJwt,
    );
    await expectDenied(
      `authenticated ${table} updates`,
      table,
      {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({}),
      },
      authenticatedJwt,
    );
    await expectDenied(
      `authenticated ${table} deletes`,
      `${table}?ctid=not.is.null`,
      {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      },
      authenticatedJwt,
    );
  }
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
  await expectRpcDenied(`anon ${fn} rpc`, fn);
  if (authenticatedJwt) {
    await expectRpcDenied(`authenticated ${fn} rpc`, fn, authenticatedJwt);
  }
}

if (authDatabaseUrl) {
  await verifyPostgresRolePosture(authDatabaseUrl, tables, progressionFunctions);
}

console.log(
  `RLS verification passed: anon${authenticatedJwt ? " and authenticated PostgREST JWT" : ""}${authDatabaseUrl ? " + PostgreSQL catalog/SET ROLE authenticated" : ""} cannot read or mutate any of the ${tables.length} tables or execute any of the ${progressionFunctions.length} server RPCs.`,
);

async function expectRpcDenied(label, fn, bearerToken = anonKey) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${bearerToken}`,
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

async function expectDenied(label, path, init = {}, bearerToken = anonKey) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${bearerToken}`,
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

function assertAuthenticatedJwt(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("SUPABASE_AUTHENTICATED_JWT must be a signed JWT.");
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("SUPABASE_AUTHENTICATED_JWT contains an invalid JWT payload.");
  }
  if (payload.role !== "authenticated") {
    throw new Error(
      `SUPABASE_AUTHENTICATED_JWT must have the authenticated role; received ${String(payload.role)}.`,
    );
  }
}

async function verifyPostgresRolePosture(
  connectionString,
  expectedTables,
  expectedFunctions,
) {
  const pool = new pg.Pool({
    connectionString,
    ssl: connectionString.includes("localhost")
      ? undefined
      : { rejectUnauthorized: false },
    max: 1,
  });
  const client = await pool.connect();
  try {
    const publicTablesRes = await client.query(`
      select tablename, rowsecurity
      from pg_tables
      where schemaname = 'public'
      order by tablename
    `);

    const byName = new Map(
      publicTablesRes.rows.map((row) => [row.tablename, Boolean(row.rowsecurity)]),
    );
    for (const table of expectedTables) {
      if (!byName.has(table)) {
        throw new Error(`Missing expected public table: ${table}`);
      }
      if (!byName.get(table)) {
        throw new Error(`RLS is disabled on public.${table}`);
      }
    }
    const unexpectedTables = publicTablesRes.rows
      .map((row) => row.tablename)
      .filter((name) => !expectedTables.includes(name));
    if (unexpectedTables.length > 0) {
      throw new Error(
        `Public tables missing from verify-supabase-rls.mjs: ${unexpectedTables.join(", ")}`,
      );
    }

    const policiesRes = await client.query(`
      select tablename, policyname, roles::text[] as roles, cmd, qual, with_check
      from pg_policies
      where schemaname = 'public'
    `);
    for (const policy of policiesRes.rows) {
      if (
        policy.roles.some((role) => ["public", "anon", "authenticated"].includes(role))
      ) {
        throw new Error(
          `Unexpected public/anon/authenticated policy "${policy.policyname}" on public.${policy.tablename}`,
        );
      }
    }

    for (const table of expectedTables) {
      const privRes = await client.query(
        `
          select
            has_table_privilege('anon', format('public.%I', $1::text), 'SELECT') as anon_sel,
            has_table_privilege('anon', format('public.%I', $1::text), 'INSERT') as anon_ins,
            has_table_privilege('anon', format('public.%I', $1::text), 'UPDATE') as anon_upd,
            has_table_privilege('anon', format('public.%I', $1::text), 'DELETE') as anon_del,
            has_table_privilege('authenticated', format('public.%I', $1::text), 'SELECT') as auth_sel,
            has_table_privilege('authenticated', format('public.%I', $1::text), 'INSERT') as auth_ins,
            has_table_privilege('authenticated', format('public.%I', $1::text), 'UPDATE') as auth_upd,
            has_table_privilege('authenticated', format('public.%I', $1::text), 'DELETE') as auth_del
        `,
        [table],
      );
      const row = privRes.rows[0];
      if (
        row.anon_sel ||
        row.anon_ins ||
        row.anon_upd ||
        row.anon_del ||
        row.auth_sel ||
        row.auth_ins ||
        row.auth_upd ||
        row.auth_del
      ) {
        throw new Error(
          `Table privilege leak on public.${table}: ${JSON.stringify(row)}`,
        );
      }
    }

    for (const fn of expectedFunctions) {
      const fnRes = await client.query(
        `
          select
            p.prosecdef,
            coalesce(array_to_string(p.proconfig, ','), '') as config,
            has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
            has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
            has_function_privilege('service_role', p.oid, 'EXECUTE') as service_exec
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = $1
        `,
        [fn],
      );
      if (fnRes.rows.length === 0) {
        throw new Error(`Missing expected server RPC public.${fn}`);
      }
      for (const proc of fnRes.rows) {
        if (!proc.prosecdef) {
          throw new Error(`RPC public.${fn} is not SECURITY DEFINER`);
        }
        if (!proc.config.includes("search_path=")) {
          throw new Error(
            `RPC public.${fn} lacks pinned search_path = '': config=${proc.config}`,
          );
        }
        if (proc.anon_exec || proc.auth_exec || !proc.service_exec) {
          throw new Error(
            `RPC privilege mismatch on public.${fn}: ${JSON.stringify(proc)}`,
          );
        }
      }
    }

    // Exercise actual runtime role denials for both `anon` and `authenticated`
    // inside rolled-back read-only transactions.
    for (const role of ["anon", "authenticated"]) {
      for (const table of expectedTables) {
        await client.query("begin read only");
        try {
          await client.query(`set local role ${role}`);
          let failedWith42501 = false;
          try {
            await client.query(`select 1 from public."${table}" limit 1`);
          } catch (err) {
            if (err && typeof err === "object" && err.code === "42501") {
              failedWith42501 = true;
            } else {
              throw err;
            }
          }
          if (!failedWith42501) {
            throw new Error(
              `Expected PostgreSQL 42501 under SET LOCAL ROLE ${role} for public.${table}`,
            );
          }
        } finally {
          await client.query("rollback");
        }
      }
    }

    console.log(
      `PASS: PostgreSQL catalog & runtime role checks verified all ${expectedTables.length} tables and ${expectedFunctions.length} RPCs deny both anon and authenticated.`,
    );
  } finally {
    client.release();
    await pool.end();
  }
}
