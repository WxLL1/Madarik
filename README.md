# Madarik — مدارك

A free, Arabic-only platform for short daily mental challenges: a 6-stage daily
gauntlet (`/daily`), seven standalone games (Word Connections, Visual Matrix
Memory, Mini Sudoku, Logic Grid Puzzles, N-Back, Reverse Sequence Recall, and
Roots & Derivation `/roots`), plus a 90-second Weekend Speed Blitz
(`/speed-blitz`), Friend Challenges (`/c/[code]`), Private Leagues (`/leagues`),
a personal performance dashboard (`/profile`), and an offline-capable mobile PWA
shell (`/offline` + `/sw.js`). Entertainment, not therapy. Guests can play every
game instantly; free accounts (Better Auth) save progress, XP, ranks, streaks,
achievements, and leaderboard entries in the database — localStorage never holds
progress data.

Phase 2 ([`tasks.md`](tasks.md)), the content-bank & scalability expansion
(`C0`–`C5` in [`tasks2.md`](tasks2.md)), and Phase 3 hardening, growth, and E10
QA/launch-gate closure ([`tasks3.md`](tasks3.md)) are implemented.

The full product requirements live in [`docs/PRD.md`](docs/PRD.md). The
aesthetic direction and token conventions live in
[`docs/design.md`](docs/design.md). Agent instructions live in
[`AGENTS.md`](AGENTS.md).

## Requirements

- Node.js 20+
- npm

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in values; Supabase keys from M4, auth keys from P1
npm run dev
```

Open http://localhost:3000. The entire UI is Arabic and RTL
(`lang="ar" dir="rtl"`).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm test` | Vitest, single run |
| `npm run test:watch` | Vitest, watch mode |
| `npm run puzzles:new` | Scaffold a blank Word Connections draft template (`scripts/puzzles/README.md`) |
| `npm run puzzles:generate` | Assemble validated Word Connections drafts offline from the curated group bank |
| `npm run puzzles:validate` | Validate one Word Connections file or the draft directory with automated content checks |
| `npm run puzzles:import` | Validate and upsert drafts to Supabase (`--usage bank` default, or `--usage daily`) without approving or publishing |
| `npm run puzzles:review` | Review and approve `word_connections` drafts with the 5-point checklist |
| `npm run puzzles:publish` | Assign `publish_date` values to approved unscheduled `daily` puzzles |
| `npm run puzzles:check-buffer` | Verify at least a 14-day runway of approved scheduled daily puzzles |
| `npm run sudoku:generate` | Generate offline unique-solution Sudoku drafts (`scripts/sudoku/README.md`) |
| `npm run sudoku:validate` | Validate Sudoku drafts (`countSolutions = 1`, clue-count windows) |
| `npm run sudoku:import` | Validate and import Sudoku drafts to `sudoku_puzzles` as `draft` |
| `npm run sudoku:review` | Review and approve `sudoku_puzzles` drafts |
| `npm run logic-grid:new` | Scaffold a blank Logic Grid draft template (`scripts/logic-grid/README.md`) |
| `npm run logic-grid:skeleton` | Generate deterministic unique-solution Logic Grid skeletons offline before MSA authoring |
| `npm run logic-grid:validate` | Validate Logic Grid drafts (schema, clue satisfaction, unique solution) |
| `npm run logic-grid:import` | Validate and import Logic Grid drafts to `logic_puzzles` as `draft` |
| `npm run logic-grid:review` | Review and approve `logic_puzzles` drafts |
| `npm run speed-blitz:generate` | Generate offline Speed Blitz draft questions (`scripts/speed-blitz/README.md`) |
| `npm run speed-blitz:validate` | Validate Speed Blitz drafts (`recomputeAnswer`, tier checks, uniqueness) |
| `npm run speed-blitz:import` | Validate and import Speed Blitz drafts to `blitz_questions` as `draft` |
| `npm run speed-blitz:review` | Review and approve `blitz_questions` drafts |
| `npm run verify:rls` | Verify that `anon` and `authenticated` roles cannot read/write any table or run server-only RPCs |
| `npm run format` | Prettier, write |
| `npm run format:check` | Prettier, check only |

Additional headless Chromium QA harnesses live under `scripts/qa/`
(`failure-states.mjs`, `matrix-timer.mjs`, `mobile-rtl-sweep.mjs`, and
`perf-lab.mjs`).

## Environment

See [`.env.example`](.env.example):

- `NEXT_PUBLIC_SITE_URL` — public site origin, used for metadata.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` —
  server-only Supabase credentials (required from milestone M4).
- `AUTH_DATABASE_URL` — Better Auth's direct Postgres connection
  (the Supabase connection pooler URI), required from milestone P1.
- `BETTER_AUTH_SECRET` — Better Auth session signing secret (also used as
  fallback when `MADARIK_GAME_SIGNING_SECRET` is unset).
- `MADARIK_GAME_SIGNING_SECRET` — dedicated HMAC secret for stateless game
  challenge/session tokens (Speed Blitz guest run tokens, Sudoku
  `challenge_token`s, and deterministic daily bundle seeds). Falls back to
  `BETTER_AUTH_SECRET` when unset so rotating auth secrets does not alter
  daily puzzles.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`,
  `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` — optional OAuth social providers
  (authentication is OAuth-only with `emailAndPassword` disabled); each is
  enabled only when both of its values exist.
- `MADARIK_LAUNCH_DATE` — the date of puzzle #1, `YYYY-MM-DD` in
  Asia/Riyadh.
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` — optional distributed
  rate limiting via Upstash Redis; when absent, `DistributedRateLimiter` falls
  back to Postgres (`public.api_rate_limits`) via `check_rate_limit` and a
  bounded in-process map.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  `CRON_SECRET` — optional Web Push (VAPID) notifications and hourly reminder
  cron (`GET /api/cron/push-reminders`).
- `SUPABASE_AUTHENTICATED_JWT` — optional `authenticated`-role Supabase JWT used
  by `verify:rls` / `.github/workflows/supabase-rls-verify.yml` for HTTP RLS probes
  alongside direct PostgreSQL role verification.

Server secrets are validated lazily by `lib/env.server.ts` and never reach the
client bundle (`server-only` guard). The example launch date is a placeholder,
not a confirmed product launch date; set the real puzzle #1 date before launch.

## Content pipelines & game serving

Each game follows the content rules locked in [`docs/PRD.md`](docs/PRD.md) §5–§6:

- **Daily Puzzle & Word Connections (`daily_puzzle` / `word_connections`):**
  [`/daily`](app/daily/page.tsx) serves the shared 6-stage daily gauntlet
  combining all 6 games (`word_connections`, `matrix`, `sudoku`, `logic_grid`,
  `n_back`, `reverse_recall`), while [`/word-connections`](app/word-connections/page.tsx)
  serves standalone approved bank/past-daily puzzles. Both draw from the offline
  curated MSA `puzzles` bank (no AI API), Zod + `normalizeArabic` checks,
  5-point founder review, and `approved`-only serving partitioned across
  `usage = 'bank'` and scheduled `usage = 'daily'`
  ([`scripts/puzzles/README.md`](scripts/puzzles/README.md)).
- **Mini Sudoku (`sudoku`):** sole bounded exception to *"never generated during
  gameplay"*. Generates unique numeric puzzles on demand on the server
  (`lib/game/sudoku-generator.ts`, `countSolutions === 1`) with HMAC-signed
  `challenge_token`s and `challenge_nonce` replay protection (`0` active
  reads/writes on `sudoku_puzzles`, no guest DB queries; `63` legacy approved
  rows remain untouched for historical records). Offline diagnostics live in
  [`scripts/sudoku/README.md`](scripts/sudoku/README.md).
- **Weekend Speed Blitz (`speed_blitz`):** approved bank holds **3,180**
  questions (`1,060` per tier / `265` per type per tier) with batch review
  (`--approve-batch`) and bounded Postgres `draw_blitz_questions` RPC draws
  (≤ 160 rows/run, `13.409 ms` warm RPC / `2.219 ms` inner `Index Only Scan`)
  ([`scripts/speed-blitz/README.md`](scripts/speed-blitz/README.md)).
- **Logic Grid Puzzles (`logic_grid`):** approved bank holds **60** puzzles
  (`30` × 3×3, `30` × 4×4) authored offline without any AI API (deterministic
  unique skeletons + human-reviewed MSA clues) and served via the lightweight
  `get_logic_catalog` RPC (`7.225 ms`) plus single-puzzle payload fetch
  ([`scripts/logic-grid/README.md`](scripts/logic-grid/README.md)).
- **Roots & Derivation (`roots`):** [`/roots`](app/roots/page.tsx) draws from a
  curated offline MSA trilateral root-and-derivation bank validated with
  `normalizeArabic` (`lib/game/roots.ts`, no runtime AI), verified server-side
  and integrated into XP, streaks, daily challenges, and share cards.

### Live bank & database snapshot

Measured against the live Supabase Postgres project (`madarik`):

| Surface / Table | Approved count | Storage (`pg_total_relation_size`) |
| --- | --- | --- |
| `puzzles` (`word_connections`: `daily` + `bank`) | `150` | `304 kB` |
| `sudoku_puzzles` (legacy only; active play generates on demand) | `63` (`21` per size) | `176 kB` |
| `blitz_questions` | `3,180` (`1,060` per tier) | `2,376 kB` |
| `logic_puzzles` | `60` (`30` × 3×3, `30` × 4×4) | `240 kB` |

Total database size (`pg_database_size`): **`18 MB`** of the `500 MB` free-tier
ceiling.

## Daily puzzle API

`GET /api/daily` resolves the current date in Asia/Riyadh and builds today's
deterministic 6-stage daily bundle (`{ number, date, stages }`) using today's
approved `word_connections` puzzle (`usage = 'daily'`, exact `publish_date`
match) alongside the day's deterministic `matrix`, `sudoku`, `logic_grid`,
`n_back`, and `reverse_recall` stages. It does not accept a caller-supplied
date, never falls back to a future puzzle, and keeps `sudoku` and `logic_grid`
solutions strictly server-side (verified via `POST /api/games/daily/verify` and
`finish`). Its `{ "number", "date", "stages" }` response is validated by
`dailyBundlePayloadSchema`.

Errors have a stable `{ "error": { "code", "message" } }` shape:

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `DAILY_PUZZLE_NOT_FOUND` | 404 | Before launch or no approved puzzle for today |
| `DAILY_PUZZLE_UNAVAILABLE` | 502 | Supabase failure or invalid/inconsistent upstream data |
| `INTERNAL_ERROR` | 500 | Server configuration or unexpected failure |

Successful responses use `Cache-Control` with equal `max-age` and `s-maxage`
values calculated to expire no later than the next Riyadh midnight, plus an
`Expires` header. Errors always use `Cache-Control: no-store`. The route runs
at request time under Cache Components; HTTP caching happens at the response
boundary rather than freezing a date or database result into the build.

Because milestone 4.2 intentionally removes all public table privileges, the
read route uses a server-only service-role client. The events client is also
server-only and service-role based. Neither module is imported by client code,
and no Supabase key uses the `NEXT_PUBLIC_` prefix.

## Anonymous events API

`POST /api/events` accepts a strict JSON body containing `anonId`, `event`, and
`props` (plus `puzzleDate` where required or permitted). Supported event variants
defined in `lib/api/event-schemas.ts` (zero-PII `strictObject` contracts):

- Session & Phase 1 compatibility: `first_visit`, `daily_started`,
  `daily_finished`, `share_clicked`, `matrix_played`
- Unified gameplay & daily challenge funnel: `game_started`, `game_finished`,
  `daily_stage_completed`, `daily_stage_skipped`, `daily_challenge_viewed`,
  `auth_cta_clicked`
- PWA, duels, private clubs, and Web Push: `pwa_install_action`,
  `duel_created`, `duel_opened`, `duel_completed`, `league_created`,
  `league_joined`, `league_invite_shared`, `push_opt_in`

Unknown fields, malformed JSON, invalid dates, and invalid properties are
rejected before Supabase is called. Successful inserts return an empty `204`
response. Errors use the same stable error envelope as the daily route:

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `INVALID_EVENT` | 400 | Malformed JSON or an invalid event variant |
| `RATE_LIMITED` | 429 | The caller IP exceeded its fixed-window allowance |
| `EVENT_UNAVAILABLE` | 502 | Supabase rejected or could not complete the insert |
| `INTERNAL_ERROR` | 500 | Server configuration or unexpected failure |

All event responses use `Cache-Control: no-store`; `429` responses also include
`Retry-After`. The route allows 30 requests per IP per 60-second window via
`DistributedRateLimiter` (Upstash Redis when configured, falling back to the
Postgres `check_rate_limit` RPC over `public.api_rate_limits` and a bounded
in-process map).

## Supabase RLS verification

Apply the migrations in `supabase/migrations/` to the Madarik project, set
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `AUTH_DATABASE_URL` (plus optional
`SUPABASE_AUTHENTICATED_JWT`) in `.env.local` or the shell environment, then run:

```bash
npm run verify:rls
```

The check passes only when:

- Anonymous REST reads/inserts/updates/deletes (and authenticated REST probes
  when `SUPABASE_AUTHENTICATED_JWT` is set) across all **27** tables are denied
  with PostgreSQL permission error `42501` (HTTP `401` or `403`).
- All **39** server-only RPCs (`record_game_result`, `draw_blitz_questions`,
  `get_logic_catalog`, `get_me_summary`, `get_daily_state`, `get_blitz_state`,
  `start_blitz_run`, league/duel/push RPCs, etc.) are hidden (`PGRST202`) or
  denied (`42501`).
- Direct PostgreSQL catalog inspection confirms RLS is enabled on all **27**
  public tables, zero `public`/`anon`/`authenticated` policies or table
  privileges exist, all **39** RPCs use `SECURITY DEFINER` with pinned
  `search_path = ''` and `service_role`-only `EXECUTE`, and rolled-back
  `SET LOCAL ROLE anon` / `SET LOCAL ROLE authenticated` queries fail with
  `42501`.

Invalid keys and service-role keys are rejected before or during the check; the
script never sends the service-role key to PostgREST.

## CI & QA verification workflows

- `.github/workflows/ci.yml` — runs `npm run lint`, `npm run typecheck`,
  `npm run format:check`, `npm test`, and `npm run build` on `push` to `main`
  and pull requests.
- `.github/workflows/supabase-rls-verify.yml` — scheduled daily `npm run verify:rls`
  check against Supabase + PostgreSQL.
- `.github/workflows/daily-puzzle-buffer.yml` — scheduled daily
  `npm run puzzles:check-buffer` check verifying a `>= 14`-day approved daily
  puzzle runway.
