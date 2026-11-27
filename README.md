# Madarik — مدارك

A free, Arabic-only platform for short daily mental challenges: a shared daily
word-connections puzzle, a visual matrix memory game, mini sudoku, logic grid
puzzles, N-Back, reverse sequence recall, and a 90-second weekend speed blitz.
Entertainment, not therapy. Guests can play every game instantly; free
accounts (Better Auth) save progress, XP, ranks, streaks, achievements, and
leaderboard entries in the database — localStorage never holds progress data.

Phase 2 (accounts, progression systems, and the five new games) is being
implemented — [`tasks.md`](tasks.md) carries the live milestone plan (P0–P9).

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
| `npm run puzzles:generate` | Generate validated puzzle draft files in fixed batches of 10 |
| `npm run puzzles:validate` | Validate one puzzle file or the draft directory with automated content checks |
| `npm run puzzles:import` | Validate and upsert drafts to Supabase without approving or publishing them |
| `npm run verify:rls` | Verify that the configured Supabase anon key cannot read either table or insert events |
| `npm run format` | Prettier, write |
| `npm run format:check` | Prettier, check only |

## Environment

See [`.env.example`](.env.example):

- `NEXT_PUBLIC_SITE_URL` — public site origin, used for metadata.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` —
  server-only Supabase credentials (required from milestone M4).
- `AUTH_DATABASE_URL` — Better Auth's direct Postgres connection
  (the Supabase connection pooler URI), required from milestone P1.
- `BETTER_AUTH_SECRET` — auth signing secret, required from milestone P1.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`,
  `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` — optional social providers;
  each is enabled only when both of its values exist.
- `MADARIK_LAUNCH_DATE` — the date of puzzle #1, `YYYY-MM-DD` in
  Asia/Riyadh.
- `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` — local puzzle-generation credentials
  only; the CLI never exposes them to browser code. `OPENROUTER_BASE_URL` is
  optional and defaults to `https://openrouter.ai/api/v1`. The model slug must
  support OpenAI-compatible JSON Object mode.

Server secrets are validated lazily by `lib/env.server.ts` and never reach the
client bundle (`server-only` guard). The example launch date is a placeholder,
not a confirmed product launch date; set the real puzzle #1 date before launch.

## Daily puzzle API

`GET /api/daily` resolves the current date in Asia/Riyadh and serves only the
approved `word_connections` puzzle whose `publish_date` exactly matches that
date. It does not accept a caller-supplied date and never falls back to a future
puzzle. Its `{ "number", "payload" }` response is validated by
`dailyPayloadSchema`; `payload` has the complete four-group puzzle shape from
PRD §6.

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

The check passes only when anonymous reads on both tables and anonymous event
inserts are rejected with PostgreSQL permission error `42501` (HTTP 401 or 403).
Invalid keys and service-role keys are rejected before or during the check; the
script never intentionally uses the service-role key.
