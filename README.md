# Madarik — مدارك

A free, Arabic-only platform for short daily mental challenges: a shared daily
word-connections puzzle, a visual matrix memory game, mini sudoku, logic grid
puzzles, N-Back, reverse sequence recall, and a 90-second weekend speed blitz.
Entertainment, not therapy. Guests can play every game instantly; free
accounts (Better Auth) save progress, XP, ranks, streaks, achievements, and
leaderboard entries in the database — localStorage never holds progress data.

Phase 2 (accounts, progression systems, and the five new games from
[`tasks.md`](tasks.md)) and the content-bank & scalability expansion
(`C0`–`C5` in [`tasks2.md`](tasks2.md)) are implemented. Phase 3 hardening,
growth, and launch-gate closure live in [`tasks3.md`](tasks3.md).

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
| `npm run verify:rls` | Verify that the Supabase anon key cannot read/write any table or run server-only RPCs |
| `npm run format` | Prettier, write |
| `npm run format:check` | Prettier, check only |

## Environment

See [`.env.example`](.env.example):

- `NEXT_PUBLIC_SITE_URL` — public site origin, used for metadata.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` —
  server-only Supabase credentials (required from milestone M4).
- `AUTH_DATABASE_URL` — Better Auth's direct Postgres connection
  (the Supabase connection pooler URI), required from milestone P1.
- `BETTER_AUTH_SECRET` — Better Auth signing secret, also used for HMAC-signed
  stateless game tokens (Speed Blitz guest run tokens, Sudoku
  `challenge_token`s, and deterministic daily bundle seeds).
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`,
  `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` — optional OAuth social providers
  (authentication is OAuth-only with `emailAndPassword` disabled); each is
  enabled only when both of its values exist.
- `MADARIK_LAUNCH_DATE` — the date of puzzle #1, `YYYY-MM-DD` in
  Asia/Riyadh.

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

### Live bank & database snapshot

Measured against the live Supabase Postgres project (`madarik`):

| Surface / Table | Approved count | Storage (`pg_total_relation_size`) |
| --- | --- | --- |
| `puzzles` (`word_connections`: `daily` + `bank`) | `60` | `176 kB` |
| `sudoku_puzzles` (legacy only; active play generates on demand) | `63` (`21` per size) | `176 kB` |
| `blitz_questions` | `3,180` (`1,060` per tier) | `3,488 kB` |
| `logic_puzzles` | `60` (`30` × 3×3, `30` × 4×4) | `240 kB` |

Total database size (`pg_database_size`): **`17 MB`** (`17,430,195` bytes of the
`500 MB` free-tier ceiling).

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
`props`. Supported variants are:

| Event | `props` | `puzzleDate` |
| --- | --- | --- |
| `first_visit` | `{}` | Not allowed |
| `daily_started` | `{}` | Required |
| `daily_finished` | `{ "result": "won" \| "lost", "mistakes": 0–4, "timeMs": number }` | Required |
| `share_clicked` | `{}` | Required |
| `matrix_played` | `{ "level": positive integer }` | Not allowed |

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
`Retry-After`. The route counts 30 requests per IP per 60-second fixed window,
including malformed requests. It reads Vercel's forwarding headers and uses a
shared limited `unknown` bucket when no valid proxy address is available.

The limiter is intentionally process-local. Serverless instances and regions do
not share counters, and cold starts reset them, so this is best-effort protection
rather than a globally enforced limit. A deployment requiring that guarantee
needs Vercel Firewall or an external shared counter; neither is configured here.

## Supabase RLS verification

Apply the migrations in `supabase/migrations/` to the Madarik project, set
`SUPABASE_URL` and `SUPABASE_ANON_KEY` in the shell environment, then run:

```bash
npm run verify:rls
```

The check passes only when anonymous reads and inserts on all 20 tables are
rejected with PostgreSQL permission error `42501` (HTTP 401 or 403), and
all 15 server-only RPCs (including `draw_blitz_questions`, `get_logic_catalog`,
`get_me_summary`, `get_daily_state`, `get_blitz_state`, and `start_blitz_run`)
are hidden (`PGRST202`) or denied (`42501`). Invalid keys and service-role keys are
rejected before or during the check; the script never intentionally uses the
service-role key.
