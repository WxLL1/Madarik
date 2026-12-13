# Madarik — Tasks

Order: Phase 2 = P0 → P9 (below). Phase 1 (M1–M10) is complete and kept as
history at the end of this file.
Rule: pure logic in `lib/` is written and tested before the UI that consumes it.
Rule: the database and authenticated accounts are the source of truth for all
user progress; localStorage holds only the analytics anon ID and non-essential
UI preferences — never progress, achievements, scores, or account data.

## Skills

**Project-authored** — `.opencode/skills/`, not managed by the skills CLI:

- `arabic-rtl` — auto-loaded. Load before any UI, style, or Arabic-copy change.
  RTL layout, bidi, typography, normalization, MSA copy, QA gate.

**CLI-managed** — `.agents/skills/`, pinned in `skills-lock.json`. Auto-loaded:

| Skill | Use it for |
|---|---|
| `shadcn` | every component/registry change (P1.5, P5–P8; Phase 1: 1.2, M6–M9) |
| `supabase-postgres-best-practices` | P1.3 schema/migrations, P2.2 SQL, P4 banks; Phase 1: M4 |
| `vercel-react-best-practices` | P2.4/P5/P6 data fetching + bundles; Phase 1: 10.3 |
| `vitest` | P2, P4, P9; Phase 1: M2, 3.6, 4.8, 5.8 |
| `core-web-vitals` | P9.4 perf; Phase 1: 10.3 |
| `find-skills` | only when looking for a new skill |
| `hallmark` | new surfaces only — P1.5 auth, P5 game pages, P6 home area, P8 profile |
| `impeccable` | refining an existing surface — default for P3, P6, P7 |
| `frontend-design` | aesthetic direction only (palette, type, layout) |
| `better-auth-best-practices` | P1.1–P1.4 Better Auth server/client, adapters, sessions, env |
| `better-auth-security-best-practices` | P1.4 session/route guards, trusted origins, rate limits; P2.3 |
| `email-and-password-best-practices` | P1.2/P1.5 email + password sign-up/sign-in flows |
| `tanstack-query-best-practices` | P2.4 client data hooks; P6/P8 server-state reads |
| `accessibility` | P5 game-page a11y gates, P9.4 mobile RTL/a11y sweep |
| `code-review` | P9.1 final standards/spec review of the Phase 2 diff |
| `systematic-debugging` | any failing test/bug during P2/P9 before proposing fixes |

**Design precedence — resolve every overlap this way:**

1. A screen that does not exist yet → `hallmark`.
2. Any change to a screen that already exists → `impeccable`. Never `hallmark`
   (it forbids existing designs).
3. Direction/palette/type decided before building → `frontend-design`, then hand
   off to the skill above.

Never load two design skills in the same task. `arabic-rtl` always applies on top
of whichever one you pick.

**Explicit-only** — sets `disable-model-invocation: true`, never auto-loads, call
it with the `skill` tool:

- `review-animations` — invoke before marking any motion-bearing task done
  (Phase 1: 6.4, 6.8, 7.3; Phase 2: the P5 timer/reveal/score animations).

**Blocked** in `.opencode/opencode.json` (global skills irrelevant here):
`anatomy`, `frontend-slides`, `nevermind-slides`, `research-to-motion-slides`,
`reverse-engineer-anything`.

Adding or updating a CLI skill: `npx skills add <owner/repo> -s <skill> -y`,
then commit `skills-lock.json` in the same commit.

---

# Phase 2 — Accounts, progression systems & new games (P0–P9)

Mandate: Better Auth accounts; the database is the single source of truth for
user progress (localStorage keeps only the analytics anon ID and non-essential
UI preferences); XP, ranks, server streaks, adaptive difficulty, daily
challenges, leaderboards, achievements; five new games (Mini Sudoku, Logic Grid
Puzzles, N-Back, Reverse Sequence Recall, Weekend Speed Blitz with a 90-second
run, combo, and a weekly DB leaderboard); every game on the home page as an
individual card; a leaderboard section in the Brain Challenge area; and the
pinned copy replacements of PRD §2/§5.18.

Founder decisions (locked 2026-11-26; reconciled 2026-12-07 in `tasks3.md` `E0`):

- Guests play every game without an account; saving, XP, streaks, and
  leaderboards require sign-in.
- Sign-in = OAuth-only via Google and GitHub social providers, each enabled
  only when its credentials exist in the environment (`emailAndPassword`
  disabled in `lib/auth.ts`; superseded earlier `email + password` draft).
- Daily Puzzle (`/daily`) = shared 6-stage gauntlet (`daily_puzzle`) combining
  all 6 games, alongside always-available standalone Word Connections
  (`/word-connections`); leaderboards are restricted to `speed_blitz` (weekly)
  and `xp` (cumulative `total_xp`), per-game leaderboards removed.
- Weekend Speed Blitz is always playable; its weekly window is Sunday 00:00 →
  Saturday 24:00 Asia/Riyadh (the week ends with the Fri–Sat weekend; the
  reset is implicit via `week_start`, and personal bests are preserved
  forever).
- Mini Sudoku: 4×4 → 6×6 → 9×9, classic rectangular regions.

> Note: Phase 2 (`P0–P8`) and the `tasks2.md` expansion (`C0–C5`) are
> implemented. Remaining Phase 2 launch gates (`P9.1–P9.5`) are formally
> verified and closed at the end of Phase 3 in `tasks3.md` (`E10.4`).

Canonical rules live in the PRD (§5.6–§5.11 systems, §5.12–§5.18 games and
surfaces). Dependency order: P0 → P1 → P2 → (P3 ∥ P4) → P5 → P6 → P7 → P8 →
P9. P7 may start once the P3/P5/P6 surfaces exist. A milestone starts only
after its dependency's exit criteria are met.

## P0 — Planning & documentation (no code changes)

- [x] P0.1 Write the Phase 2 plan into tasks.md: order, dependencies, subtasks,
      completion criteria — before any implementation.
- [x] P0.2 Rewrite docs/PRD.md: positioning + pinned copy, Phase 2 scope,
      accounts/data ownership, XP/ranks/streaks/daily-challenges/adaptive
      difficulty/leaderboards/achievements rules, all seven game specs, content
      pipeline for the three new banks, data model, endpoints, architecture,
      localStorage schema v2.

> P0.2 notes: §1–§4 and §9–§12 keep their numbers so cross-references from
> design.md and the arabic-rtl skill survive; new functional requirements land
> as §5.6–§5.18 and the systems rules as §5.4/§5.7–§5.11. The retired
> disclaimer and «بلا تسجيل» are pinned as banned strings in §2. The daily
> puzzle keeps its Wordle-style client-solution accepted risk; sudoku, logic,
> and blitz solutions/answers stay server-side.
- [x] P0.3 Update AGENTS.md: principles (accounts + DB source of truth), stack
      (+ Better Auth/Kysely/pg), Phase 2 scope, game logic rules, persistence
      rules, backend/security, content validation for the new banks.

> P0.3 notes: the Next.js agent-rules block is preserved byte-for-byte; the
> persistence rules now forbid any progress data in localStorage and define
> the one-time first-sign-in import.
- [x] P0.4 Update README.md, .env.example, docs/design.md (Phase 2 surfaces),
      models.md (Phase 2 assignments), and the arabic-rtl skill's copy rules
      (the pinned description replaces the retired disclaimer).

> P0.4 notes: README no longer claims «no sign-up, no accounts» and documents
> the new env vars; design.md gains the Phase 2 surfaces section (locked
> tokens, accent-forward blitz card, no medal colors); models.md gains the
> P0–P9 assignment table; the arabic-rtl skill now pins the new description
> and bans the retired strings, and its timezone rule points at PRD §5.6.

**Exit:** plan + docs fully consistent; zero changes under app/, components/,
lib/, supabase/, scripts/. — **Met (2026-11-26).**

## P1 — Authentication foundation (Better Auth)

- [x] P1.1 Dependencies: better-auth, kysely, pg (+@types/pg); extend
      lib/env.server.ts (AUTH_DATABASE_URL, BETTER_AUTH_SECRET,
      GOOGLE_CLIENT_ID/SECRET, GITHUB_CLIENT_ID/SECRET) + .env.example + tests.

> P1.1 notes: better-auth 1.7.28, kysely 0.29.9, pg 8.23.1 (+@types/pg). The
> shared server schema gains AUTH_DATABASE_URL (postgres/postgresql URLs
> only — an https Supabase URL fails loudly) and BETTER_AUTH_SECRET (≥ 32
> chars); the social-provider pairs are validated all-or-nothing via
> superRefine (empty strings count as absent) and resolveSocialProviders
> turns the validated env into the betterAuth socialProviders config.
> .env.example needed no change (P0.4 already documented the vars). Env tests
> cover the full parse, both half-configured pairs, protocol/secret shapes,
> and provider resolution.

- [x] P1.2 lib/auth.ts (Better Auth instance: Kysely Postgres dialect over the
      Supabase connection, email + password, social providers only when their
      keys exist, trustedOrigins from the site URL) + lib/auth-client.ts +
      app/api/auth/[...all]/route.ts.
      **Skill:** better-auth-best-practices + email-and-password-best-practices.

> P1.2 notes: lib/auth.ts (server-only) builds a Kysely PostgresDialect over a
> pg.Pool on AUTH_DATABASE_URL (session pooler per PRD §8), passes
> secret/baseURL/trustedOrigins explicitly from the validated env
> (NEXT_PUBLIC_SITE_URL) so a bad value fails the build with the Arabic error
> instead of failing at request time; emailAndPassword.enabled with no email
> verification (not in Phase 2 scope); google/github enabled only with
> credentials. lib/auth-client.ts uses better-auth/react; the catch-all route
> spreads toNextJsHandler — safe under cacheComponents because Better Auth's
> handler reads request headers/cookies, which stops prerendering. Gates:
> 557 tests, typecheck, eslint, prettier, and `next build` green
> (/api/auth/[...all] dynamic). Live against the real pooler connection: the
> instance boots and its schema check reports the expected P1.3 boundary —
> the database already holds EMPTY pre-existing user/session/account/
> verification tables in an old snake_case shape (0 rows each; likely an
> earlier manual attempt) that the reviewed P1.3 migrations must replace.
> Local .env.local gained the two auth vars (a generated secret; the pooler
> URI with the password percent-encoded).
- [x] P1.3 Migrations (supabase/migrations): Better Auth tables (CLI-generate,
      reviewed), profiles, game_progress, game_results,
      daily_challenge_completions, user_milestones, achievements,
      user_achievements, sudoku_puzzles, logic_puzzles, blitz_questions,
      blitz_runs — with indexes, UNIQUE constraints (incl.
      (user_id, platform_day)), and RLS deny-all; extend
      scripts/verify-supabase-rls.mjs to every new table.
      **Skill:** supabase-postgres-best-practices.

> P1.3 notes: the remote project already carried four uncommitted migrations
> (20261126140914+) from an earlier attempt, whose files were lost — its
> Better Auth tables were snake_case (Better Auth 1.7 writes camelCase and its
> runtime schema check rejected them) and the app tables diverged from PRD §7.
> All divergent tables were verified empty (0 rows) before touching anything;
> puzzles (60) and events (396) were untouched. Three reviewed migrations land
> in supabase/migrations and are applied remotely via MCP:
> reconcile_better_auth_tables (drop the empty stale auth tables, recreate
> from `npx auth@latest generate` + the rateLimit table, re-add the seven
> app-table FKs on delete cascade), align_phase2_app_tables (drop the three
> stale progression functions — their p_xp parameter violated PRD §5.7; add
> profiles and achievements with the §5.10 set of 11 seeded rows; game_results
> category→mode; blitz_questions difficulty→tier + tier check; user_achievements
> achievement→achievement_key + FK to achievements; game_progress pk
> (user_id, game) + best_length; blitz_runs.user_id NOT NULL + weekly
> leaderboard index; drop sudoku_puzzles.xp_reward — sudoku XP is fixed per
> size in §5.7), and enable_rls_deny_all_phase2 (RLS + revokes on all 17
> tables + 4 identity sequences, idempotent). The pre-existing daily partial
> unique (user_id, platform_day) where game='daily_connections', user_email
> unique, session_token unique, and the size/status checks were verified
> correct and kept. question_ids stays bigint[] to match the bigint
> blitz_questions.id (the PRD's uuid[] assumed uuid ids — recorded
> deviation). `npx auth check schema` passes against the live database, and
> verify:rls denies anon reads and inserts on all 19 tables. profiles.id is
> text, not uuid, because user.id is text holding UUID values (the FK requires
> matching types).

- [x] P1.4 Server session helpers (cookie session via next/headers; requireUser
      for every data route; zod-validated outputs) + route contract tests.
      **Skill:** better-auth-security-best-practices.

> P1.4 notes: lib/auth-session.ts (server-only) exposes getSession() —
> auth.api.getSession over next/headers with a Zod-validated session shape
> (z.coerce.date for the timestamps, Arabic error on an unexpected shape) —
> and requireUser(), which throws UnauthorizedError for guests; P2.3's routes
> catch it into a 401 like the /api/daily typed errors. Rate limiting is now
> database-backed (survives serverless recycling; the deny-all rateLimit
> table) with 5 requests/minute rules on /api/auth/sign-in/email and
> /api/auth/sign-up/email. Contract tests cover the guest null path, the
> validated session, ISO-string dates, the malformed-session Arabic error,
> and both requireUser outcomes (563 tests green). Live end-to-end against
> the real database on the production build: sign-up → 200 with user row +
> cookie, get-session → full session, sign-out → {success:true} with the
> session revoked server-side, sign-in → new session. Better Auth's CSRF
> origin check verified live: a POST without an Origin header is rejected
> (MISSING_OR_NULL_ORIGIN) and accepted with the trusted origin. The
> verification account was deleted afterwards (cascade confirmed: users,
> sessions, accounts all 0).
- [x] P1.5 Auth UI: /signin + /signup (email + password, Arabic provider
      buttons when enabled), header account menu (guest: دخول / إنشاء حساب;
      user: الملف الشخصي / تسجيل الخروج), /profile shell.
      **Skill:** hallmark (new surface) + arabic-rtl.

> P1.5 notes: lib/auth-forms.ts holds the pure contracts — signInSchema /
> signUpSchema (the display name must carry an Arabic letter per PRD §5.6's
> MSA-name rule; password ≥ 8 matches Better Auth's default
> minPasswordLength), describeAuthError mapping the client error codes
> (INVALID_EMAIL_OR_PASSWORD, USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL, …) and
> the bare 429 (rate limiting sends no code) to Arabic messages, and
> resolveSafeRedirect for the `?next=` param (rejects protocol-relative
> URLs, backslashes, and control characters). /signin and /signup are server
> components that bounce signed-in visitors, resolve `next`, and pass only
> provider NAMES (never credentials, from resolveSocialProviders) to the
> client forms. /profile redirects guests to /signin?next=/profile and shows
> the identity block + an honest P8 empty state. The header's AccountMenu
> (client) rides authClient.useSession() with a skeleton placeholder while
> pending, and signs out via authClient.signOut() + router.refresh(). All
> three routes export `instant = false` — each is wholly a session decision,
> the migration-guide pattern for session-reading pages under Cache
> Components (the build errors otherwise). New shadcn ui: input, label,
> field, separator, dropdown-menu (house radix-nova style, logical
> utilities). Live-verified against the real database through the browser on
> the production build: sign-up → header flips to the initial-dropdown →
> /profile (Arabic long date, Western digits via ar-u-nu-latn) → sign-out →
> guest header; guest /profile redirect honors ?next; wrong credentials and
> the hot rate-limit window both show their Arabic messages
> (INVALID_EMAIL_OR_PASSWORD text, «محاولات كثيرة جدًا…» after 429s from the
> DB-backed limiter); both auth pages bounce signed-in users to /profile.
> Better Auth's CSRF origin check caught a real port mismatch during testing
> (INVALID_ORIGIN) — trustedOrigins is build-baked via NEXT_PUBLIC_SITE_URL,
> so local verification servers must rebuild with the matching override. The
> test account and its rateLimit rows were deleted afterwards (0 users /
> sessions / accounts). 577 tests green; typecheck, lint, prettier, and
> next build clean.

**Exit:** live sign-up/sign-in/sign-out against the real database; providers
activate with keys; guests use the app anonymously; verify:rls passes for every
new table; auth UI is Arabic/RTL clean. ✅ (2026-11-27: sign-up/sign-in/
sign-out verified live through the browser UI; no provider keys configured, so
the social buttons are absent — they render from the env pairs alone;
verify:rls passed in P1.3; the physical-utility grep and the copy audit are
silent.)

## P2 — Progression systems & user data layer (server)

- [x] P2.1 Pure progression logic in lib/progression: XP table + 1,000/day cap,
      rank ladder, streak recompute from result days, daily-challenge rotation
      resolver (Riyadh weekday), adaptive rules (Sudoku unlocks, N-Back
      promotion, Reverse-recall length), Blitz score/combo/tier rules + vitest.

> P2.1 notes: seven pure modules in lib/progression — xp (per-event §5.7 table
> + applyDailyXpCap), ranks (the pinned 10-rank ladder, byte-exact Arabic
> names), streak (recomputeStreakFromDays + milestone resolver),
> daily-challenges (weekday rotation + qualification rules), adaptive (sudoku
> unlocks, N-Back promotion, reverse-recall length/display window),
> speed-blitz (points/combo/tier + week_start + run constants), achievements
> (§5.10 evaluation matching the 11 seeded keys) — plus a no-react/next purity
> guard mirroring lib/game's. lib/game/riyadh-date.ts gains getWeekday
> (a civil date's weekday is timezone-independent; feeds §5.9 and §5.11).
> Founder decision (2026-11-27): blitz tier ladder is combo 0–2 → tier 1,
> 3–5 → tier 2, 6+ → tier 3; a miss resets the combo to 0, landing the tier
> back at 1 (PRD §5.16 pins only the direction — same precedent as the matrix
> grid thresholds). Cap semantics: an over-cap event is partially awarded,
> never rejected or deferred — "results always record what was actually
> awarded" (§5.7). Streak: recomputed from distinct result days ending today
> or yesterday, best = longest run over full history, future days rejected;
> milestones resolve once each against the granted set. GAME_KEYS locked here
> (daily_connections pinned by the P1.3 partial-unique index; matrix, sudoku,
> logic_grid, n_back, reverse_recall, speed_blitz) — P2.2's SQL and P2.3's
> routes must reuse the union. Interpretations: N-Back XP =
> min(150, 5×correct) + 25 (max 175); reverse-recall XP counts distinct levels
> completed (= best length − 2 from the start length 3); a 9×9 solve satisfies
> sudoku_6x6 too (the unlock chain is server-enforced). 811 tests green (was
> 577); typecheck, eslint, prettier, and next build clean; no app/component
> changes.
- [x] P2.2 Atomic SQL function `record_game_result`: validate + insert the
      result, award XP within the daily cap, update game_progress
      bests/unlocks, recompute the streak, grant streak milestones, detect and
      credit the daily challenge (unique per user per day), unlock
      achievements — one service-role rpc call.

> P2.2 notes: migration 20261127000003 creates record_game_result
> (security definer, search_path = '', EXECUTE revoked from public/anon/
> authenticated and granted to service_role only), plus the Speed Blitz pair —
> record_blitz_answer (run open + owned, question issued, not already answered
> via the new blitz_runs.answered_ids bigint[], 90 s + 5 s close grace,
> tier == f(live combo) enforced at scoring time per the founder-approved
> 3/6 bucket model) — and close_blitz_run, which funnels through
-- record_game_result so every game shares one progression path. The function
-- mirrors lib/progression (P2.1): per-game payload validation with stable
-- error codes (INVALID_RESULT, INVALID_PAYLOAD, ADAPTIVE_LOCKED,
-- DAILY_RESULT_EXISTS, RUN_NOT_FOUND, RUN_NOT_OPEN, WINDOW_CLOSED,
-- QUESTION_NOT_ISSUED, ALREADY_ANSWERED, TIER_MISMATCH), base XP per §5.7
-- (logic XP looked up from logic_puzzles.xp_reward — XP never arrives as a
-- parameter; score derived per game, p_score honored only for speed_blitz),
-- the 1,000/day cap with partial awards (user_stats locked FOR UPDATE,
-- xp_today reset on a new xp_day), game_progress upserts (plays/solves/
-- bests; unlocked recomputed from game_results — sudoku sizes after 3 solves,
-- n-back level after 3 ≥ 80% sessions at the current level), the streak
-- recompute (gaps-and-islands over distinct platform_day ≤ today), the daily
-- challenge by EXTRACT(dow) (0 = Sunday, the §5.9 rotation; credit only on
-- the row actually inserted; +50 capped), milestones 3/7/14/30 once each
-- (user_milestones keyed by the day number as text, XP capped), and the 11
-- achievements evaluated against the post-update state. platform_day must
-- equal the DB's own Asia/Riyadh day — the client never supplies the day.
-- Discovery: P1.3's align migration dropped the stale 10-arg
-- record_game_result with a wrong argument order, so the drop was a silent
-- no-op and the old p_xp function survived; migration 20261127000004 drops it
-- by its real signature. Applied through the auth session-pooler connection
-- with the history row recorded in supabase_migrations (byte-identical to the
-- file; the first MCP apply attempt failed on a missing declare variable and
-- left no trace). Live verification against the real project with a throwaway
-- user, then cascade-deleted (0 rows remain): daily win XP 80 + duplicate
-- rejected, matrix 10×level + matrix_level_5, 3-day streak recompute +
-- milestone 3 + streak_3, n-back ADAPTIVE_LOCKED before promotion then 3×
-- ≥ 80% sessions → level 3 + 125/135 XP + nback_3back_80, blitz tier
-- mismatch/answered/unissued/window rejections + close path + RUN_NOT_OPEN,
-- Friday challenge credited once (+50) with blitz_combo_10 at max combo 12,
-- month-boundary streak island 10-31 → 11-27 = 28 days granting milestones
-- 7 and 14 (3 not re-granted, 30 unreached), the cap boundary (970 + 40 base
-- → 30 awarded, then 0), sudoku unlocks ('6' after three '4' solves, '9'
-- rejected with ADAPTIVE_LOCKED), and the four invalid-input rejections.
-- verify:rls extended: the anon key cannot execute any of the three functions
-- (PGRST202/404). 811 tests, typecheck, eslint, prettier, next build green.
- [x] P2.3 Routes: GET /api/me, GET /api/leaderboards, POST /api/games/[game]
      endpoints (zod-validated, session-guarded, all writes through rpc).

> P2.3 notes: 13 route handlers under app/api (me, leaderboards,
> games/{daily,matrix,n-back,reverse-recall}/finish, games/sudoku/{next,submit},
> games/logic/{next,submit}, games/speed-blitz/{start,answer,finish}), all
> Next.js 16 handlers (Web Request/Response, `connection()`, params-as-Promise
> where needed). Shared plumbing in lib/api/game-service.ts: withGameRoute
> (typed Arabic 500 on unexpected failures), gameSession (requireUser →
> UnauthorizedError → 401), parseGameBody/parseGameQuery (Zod gates),
> recordGameResult (the one rpc, platform day from the server clock). Errors in
> lib/api/game-errors.ts mirror the P2.2 SQL prefixes into the
> {error:{code,message,details?}} body with no-store; payload contracts in
> lib/api/game-payloads.ts. GET /api/me composes lib/progression (ranks,
> daily-challenges) over six parallel service-role reads and answers guests
> honestly with 401. GET /api/leaderboards is public by design; the
> get_leaderboard SQL function (migration 20261127000005, security definer,
> service-role-only EXECUTE, verified denied for anon) computes one row per
> user with ties to the earliest time the best value was achieved; boards
> expose display names only, never user ids. Sudoku/logic submit accept by
> canonical-JSON equality with the stored unique solution (lib/api/
> canonical-json.ts) before the rpc; next routes serve approved unsolved
> puzzles without solutions, repeat-flagging once the pool is exhausted.
> Blitz start issues per-tier buckets without answers under a 6/min limiter,
> enforces the 12-runs/day cap against blitz_runs, and refuses incomplete
> banks; answer rate-limits 120/min and reconciles the client against the
> record_blitz_answer ack; finish closes via close_blitz_run. Reverse-recall
> contract: levels_completed ∈ 0..6 and best_length = levels_completed + 3
> (the length reached; zero-success sessions must remain recordable).
> Contract tests (mocked supabase/auth on the daily-route pattern) cover 401
> guests, payload gates, rpc-arg shapes, every error-code mapping, board
> publicness, and solution-equality acceptance; lib/testing/supabase-mock.ts
> is the reusable chainable PostgREST double. 931 tests (was 811), typecheck,
> eslint, prettier, next build green; verify:rls extended with
> get_leaderboard. Live end-to-end on a throwaway account: guest 401s, all
> 13 routes, tier ladder, daily idempotency, 6×6 lock, XP 0→507 → rank 2,
> streak, achievement unlocks, sudoku/logic/blitz boards — then cascade
> cleanup back to zero rows.
- [x] P2.4 Client data hooks (session, me, leaderboards) on TanStack Query;
      hydration-safe; guest fallbacks. **Skill:** tanstack-query-best-practices.

> P2.4 notes: client data layer in lib/hooks on the fetch-daily pattern —
> fetch-me.ts and fetch-leaderboard.ts are typed fetchers (Zod-validated
> responses via the shared lib/api contracts, MeFetchError /
> LeaderboardFetchError with per-code Arabic copy and retryability: UNAUTHORIZED
> and INVALID_PAYLOAD are stable facts, network/INTERNAL retry twice). Hooks:
> use-madarik-session.ts (thin authClient.useSession wrapper → { user,
> isPending }, hydration-safe), use-me.ts (["me", userId], enabled only once the
> session resolves — guests never issue the request and nothing fabricated is
> cached; 401 surfaces as a typed error), use-leaderboard.ts
> (["leaderboards", game, category, riyadhToday] — the Riyadh day in the key so
> the blitz board refetches at the Sunday weekly rollover; disabled until the
> client knows its Riyadh date). QueryProvider gains defaults (retry: false —
> fetchers own per-code policies; refetchOnWindowFocus: false — freshness is
> navigation/invalidation-driven) and now wraps the whole layout tree so the
> header's account menu can use useQueryClient at sign-out. Sign-in, sign-up,
> and sign-out all removeQueries(["me"]) first, so no account's numbers can
> survive into another account's session or a guest's; social sign-in goes
> through a full provider redirect and needs no cleanup. The query cache stays
> in memory only — no localStorage persister (PRD storage rule). 17 new
> fetcher contract tests on the fetch-daily pattern; hooks stay thin (no DOM
> test env). 948 tests (was 931), typecheck, eslint, prettier, next build
> green; live smoke check: home page header renders guest buttons after the
> session resolves, zero console errors.

**Exit:** XP/rank/streak/challenge/achievement transitions unit-tested incl.
same-day idempotency, cap boundaries, and month/year rollovers; routes
contract-tested; one real account verified end-to-end live.

## P3 — Daily puzzle migration & localStorage reduction

- [x] P3.1 Daily result/streak/already-played served by the database for
      signed-in users; guests play with in-memory state only; one attempt per
      day enforced server-side; in-progress draft synced server-side so
      restore survives a reload without localStorage.

> P3.1 notes: migration 20261129000000 adds daily_drafts (pk user_id, FK user
> on delete cascade; platform_day + draft jsonb; RLS deny-all + revokes) —
> one row per user, so a stale day's draft is discarded on read and the next
> day's upsert replaces it. New routes, all on the P2.3 house pattern:
> GET /api/games/daily/state (connection(), service-role reads of today's
> game_results row + the draft row, stale-day drafts discarded, a payload the
> contract cannot read is a typed 500 — never a fabricated "fresh day"), and
> POST /api/games/daily/draft (upsert, refused with DAILY_RESULT_EXISTS once
> today's result exists, 20/min limiter). The daily result (PRD §5.1: status,
> guesses, mistakes, time) is now complete server-side: dailyFinishSchema
> carries guesses (≤ 8 rows) and the engine-level consistency contract
> (lib/game/daily-connections: every uniform row is a correct group, every
> non-uniform row is a mistake, win ⇔ exactly 4 distinct uniform rows before
> the 4th mistake, loss ⇔ 4 mistakes without the 4th solve) is enforced as a
> zod refine — the guesses land in game_results.payload through the existing
> record_game_result call (no SQL change), and the finish route best-effort
> deletes today's draft afterwards. Terminal guesses are never drafted (they
> go straight to finish), so a draft can never hold a game-over state.
> Client: lib/daily/daily-attempt-store is the module-level, non-persisted
> session attempt for BOTH auth states (guests: memory only, reload restarts;
> signed-in: server draft restores); lib/daily/page-state.ts reworks the
> resolver around the session (signed-in: the stored result or the session's
> terminal record outrank the puzzle request, playable waits for the server
> state so "already played" is never guessed, the live attempt outranks the
> draft; guests: memory governs); the board reports submissions to the
> screen's session layer (useDailyAttemptSync: silent draft mutation with
> retry, finish mutation that invalidates daily-state + me and treats
> DAILY_RESULT_EXISTS as "refetch the server truth"); DailyErrorState renders
> a resolver-computed message (the state route's UNAUTHORIZED/RATE_LIMITED
> copy joins the puzzle fetch's). Streak display is server-driven (PRD
> §5.4): StreakCard and the result screen read use-me for signed-in users;
> guests get the pinned §5.6 prompt «سجّل الدخول لحفظ تقدّمك ونقاطك
> والمشاركة في لوحة الصدارة.» instead of a frozen local number; the home
> puzzle card consumes the same session layer (signed-in: the stored day;
> guest: memory). sign-in/sign-up/sign-out drop the daily-state query cache
> and clear the memory attempt beside the existing me-cache cleanup. The M3
> store's daily actions (startDaily, recordDailyGuess, finishDaily,
> commitStreak) are removed with their tests; the persisted slices stay
> until P3.3 (the import reads them, matrix still uses them), and the now
> consumerless Phase 1 streak updater (lib/game/streak) is deleted — the
> server recomputes the streak from result days (§5.4). Analytics unchanged:
> daily_started once per genuinely new attempt (attempt-store existence
> check), daily_finished at the terminal guess. Live verification against
> the real project through the browser on the production build: guest win →
> result screen with the pinned sign-in prompt, localStorage holds only the
> anon ID (daily/streak/matrix slices empty), reload restarts the attempt;
> signed-in play → exactly 4 draft POSTs (terminal guess skipped) + finish →
> game_results carries all 5 guess rows (XP 90 = 100 − 10×1), user_stats
> streak 1, drafts cleared; reload → already-played from the DB; localStorage
> cleared → still finished with the server streak (the P3 exit criterion);
> one wrong guess → draft row → reload → 16 tiles, mistakes 1/4, empty
> selection restored; playing on to a loss → XP 20 + the draft gone. Zero
> console errors throughout; scripts/qa/failure-states.mjs green (the
> double-submit check now proves the UI counter and that guests persist no
> daily progress; the future-record scenario passes because the guest layer
> never reads storage — the server's day guards cover signed-in replay).

- [x] P3.2 One-time import: at first sign-in, when the server has no progress
      and the device holds Phase 1 local data, import it (best streak, matrix
      best, daily records ≤ 90 days) — zod-validated, once per device.

> P3.2 notes: import_local_progress (same migration, security definer,
> service-role-only EXECUTE, verified denied for anon) atomically re-verifies
> eligibility (no game_results / game_progress / user_milestones /
> user_achievements / challenge completions / a non-zero user_stats row →
> else IMPORT_NOT_ELIGIBLE), re-checks every day against the database's own
> Riyadh clock (today − 90 … today), inserts the historical daily rows with
> xp_awarded = 0, skips (never fabricates) a matrix entry whose best level is
> out of range — the route's zod contract rejects it first — and recomputes
> the streak with the same gaps-and-islands logic as record_game_result
> (duplicated deliberately; the live-verified P2.2 function is untouched),
> best = max(recomputed, imported). The import awards nothing at import time:
> no XP, no milestones, no challenge credits, no achievements (verified 0
> rows); per the founder decision (2026-11-29) the pinned pipeline resolves
> normally afterwards — an imported history that reaches a streak milestone
> grants its bonus at the next submission (verified live: imported days 27–28
> + a loss on the 29th → streak 3 → milestone 3 +25 XP). Route POST /api/import
> (3/min limiter) validates the device payload with progressImportRequestSchema
> (best_streak, matrix {best_level ≤ 34, plays} | null, ≤ 90 finished records,
> distinct days) and maps the SQL prefixes to typed errors. Client: 
> lib/progress-import holds the pure pieces — buildProgressImportPayload
> (finished records only, ≤ 90 most recent days, future days dropped, null
> when nothing is importable), the once-per-device marker
> madarik:v1:progress-import (the first-visit precedent; bookkeeping, not
> progress data), and hasServerProgress over /api/me; ImportOffer (home +
> /profile — the default post-sign-in landing) offers only when signed in +
> marker absent + valid non-empty local data + /api/me shows no progress;
> استيراد posts, toasts «تم استيراد تقدّمك إلى حسابك.», invalidates me, and
> marks the device; تخطّي marks it too; IMPORT_NOT_ELIGIBLE marks it (the
> account already has progress); transient failures never mark it. Live
> end-to-end through the browser: seeded Phase 1 data → sign-up → the offer
> on /profile → import → 2 historical rows (the in-progress day excluded,
> xp 0), stats {current 2, best 9}, matrix 6/12, home shows «سلسلتك الحالية:
> 2، وأفضل سلسلة: 9.»; reload → the offer never returns; /daily today stays
> playable. SQL-level checks with throwaway users (cascade-deleted, 0 rows
> remain): the happy path, streak-only import, all rejections (double
> import, future day, >90-day day, bad outcome, bad mistakes, non-object
> payload), and verify:rls extended to daily_drafts + import_local_progress.

- [x] P3.3 Store schema v2: prefs + anonId only; remove the streak/daily/
      matrix slices and rewire every consumer to server hooks; update the
      M3-era store tests.

> P3.3 notes: the persisted store (lib/store/schema.ts, MADARIK_STATE_VERSION
> = 2) now holds only the anonymous identity — madarikStateSchema is a
> strictObject of {v: 2, anonId}; no prefs exist today, so none were invented
> (an empty prefs object would be dead plumbing; the shape is additive when a
> real pref arrives). The Phase 1 (v1) shape lives on only as
> lib/store/phase1-schema.ts — the exact old contracts (streak refine, daily
> record, matrix state) — because the one-time import still reads a device's
> Phase 1 data. The v1→v2 migration (persistence.migrateMadarikState) keeps
> the anonId (recovered, or a fresh generated one when invalid) and drops the
> progress slices; read() stays version-strict and the factory saves the
> post-hydration state, which zustand's own migration already rewrote, so
> hydration itself materializes the v2 envelope. **Legacy staging (the key
> P3.2-preservation decision):** the store factory's first act is
> preserveLegacyPhase1Data (lib/progress-import/legacy-phase1-snapshot) —
> while the offer is unhandled (no madarik:v1:progress-import marker), a v1
> envelope with importable content is copied once to
> madarik:v1:phase1-progress; the import offer reads the staging copy first
> (fallback: a main key not yet rewritten), and markImportHandled (import /
> skip / IMPORT_NOT_ELIGIBLE) deletes the staging copy with the marker. This
> is deliberately bounded bookkeeping: never read by gameplay, validated with
> the phase1 schema, deleted when the offer concludes; without it, the v2
> store's first write (e.g. a guest matrix play before signing in) would
> destroy the import's data source for exactly the users it exists to serve.
> Consumers rewired to server hooks: the matrix screen, start state, and
> game-over state read the best through /api/me (getMatrixProgress in
> lib/api/me) and record through a wired POST /api/games/matrix/finish — the
> P2.3 route existed with tests but no client called it; useMatrixFinish
> (lib/hooks, postGameJson + gameResultSummarySchema) posts once per finished
> game, never auto-retries (a repeat post is a distinct game), invalidates
> me, and the game-over screen surfaces a retry affordance on retryable
> failures; the new-best moment compares against the pre-refetch server best.
> Guests see no numbers anywhere (nothing is saved): the entry card, matrix
> start, and game-over show the pinned §5.6 prompt (extracted to
> components/guest-save-prompt; StreakGuestPrompt renamed and the streak
> summary props reduced to current/best), and the rules line «يُحفظ أفضل
> مستوى على جهازك فقط.» became «يُحفظ أفضل مستوى في حسابك عند تسجيل
> الدخول.» — the old device-only claim was now false. The Phase 1 store
> actions recordMatrixPlay + reset are deleted (reset had no callers;
> updateMatrixBestLevel and useMadarikHydration had no remaining consumers
> and were removed with their tests), and the daily attempt record type
> moved to lib/daily/daily-record.ts (DailyRecord — the shared contract of
> the memory attempt, the stored result, and the draft). Tests: schema.test
> rewritten for v2 (progress slices now REJECTED), phase1-schema.test carries
> the v1 validation suite, madarik-store.test rewritten (v2 envelope,
> v1→v2 migration keeping the anonId, staging integration incl. handled/empty/
> corrupt/no-restage, storage-failure semantics, no actions), new
> legacy-phase1-snapshot.test, build-import-payload.test over the Phase 1
> snapshot with dynamic Riyadh dates, marker test covers the staging
> discard. QA: failure-states' storage proof strengthened to the full
> envelope — exactly {state:{v:2,anonId},version:2} plus the first-visit
> marker and nothing else — after a guest daily guess (13/13 PASS, the v1
> corrupt variants now exercise the migration). Live verification on the
> production build through the browser: guest → matrix start/game-over show
> the pinned prompt, a played game persists nothing (v2-only envelope, zero
> /api/games posts), the daily double-submit leaves only the anon ID;
> signed-in → winning to level 3 then losing fires exactly one
> POST /api/games/matrix/finish (200) → me progress {bestLevel 3, plays 1},
> game-over shows «أفضل مستوى سُجّل لك: 3» + the new-best badge after the me
> refetch, and the home card + /matrix start screen show the server numbers;
> staging/import → seeded v1 envelope → load stages it (anonId preserved,
> main key migrated to v2) → sign-up → offer → import → 1 historical row
> (xp 0), stats {current 0 (island gap), best 9}, matrix 6/12, staging
> deleted, marker set → reload → the offer never returns; entry card shows
> «أفضل مستوى وصلتَ إليه: 6.» — then both throwaway accounts cascade-deleted
> back to zero rows. Gates: 1007 tests (was 995), typecheck, eslint,
> prettier, next build green.

**Exit:** a signed-in user's progress survives clearing localStorage and
appears on a second device; guests leave no persisted progress; a QA script
proves localStorage holds no progress data; suite green.

## P4 — Game engines & content banks (pure logic first)

- [x] P4.1 Sudoku: offline generator + solver-verified unique solutions
      (4×4/6×6/9×9), validation CLI, import/review/approve scripts;
      lib/game/sudoku.ts (givens vs editable, live conflict checks, completion
      check) + tests. **Skill:** vitest.

> P4.1 notes: the pure engine (lib/game/sudoku.ts) represents every grid as a
> flat size² array with 0 = empty and owns the geometry (2×2, 2×3 — 2 rows tall
> × 3 wide — and 3×3 boxes), findConflicts (indices of every row/column/region
> duplicate — the live check P5.1 will highlight), isCellEditable + clueCount
> (givens vs editable is the 0/nonzero contract; the UI never colors alone),
> isCompleteSolution, givensMatchSolution (every given sits on the stored
> solution — the PRD §5.12 server acceptance), and countSolutions: a
> bitmask backtracking solver with an MRV cell heuristic that counts up to a
> cap (default 2), so hasUniqueSolution ≡ count = 1 is the PRD §6 uniqueness
> proof. Schemas live beside the engine: sudokuPuzzleContentSchema (size,
> payload{givens}, solution) for DB rows and sudokuBankItemSchema (plus a
> local uuid id) for draft files; both superRefine length/range/subset/
> complete-solution rules. SUDOKU_DIFFICULTY_RANGES pins the per-size/tier
> clue windows (4×4: 9–11/7–9/5–7, 6×6: 20–24/16–20/12–16, 9×9: 36–44/30–38/
> 24–32) — the bank stores no difficulty column, so tiers bound generation and
> validation only. Bank pipeline in scripts/sudoku/ mirrors scripts/puzzles/
> (pure logic separated from thin CLI entries, injectable RandomSource over
> lib/game/shuffle's contract): generation.ts generates a solved grid by
> randomized backtracking then digs holes in random order while the solver
> still counts exactly 1 — a candidate that cannot reach its tier ceiling is
> discarded whole, never repaired — and writes one <uuid>.json draft per
> puzzle with wx semantics; validation.ts adds the window check, the solver
> proof, and cross-file duplicate UUID/solution/givens detection with the
> daily report format; import-puzzles.ts fingerprints drafts by
> (size, givens, solution), refuses the whole run against any identical
> approved row, skips already-banked drafts (idempotent re-runs; the DB's
> serial id is assigned at insert), and inserts one all-draft batch through
> the service-role key (the daily pipeline's env validator is reused, so anon
> keys stay rejected); review-puzzles.ts lists/approves drafts with three
> explicit confirm flags (givens, difficulty, playability), draft→approved
> only, guarded by an .eq("status","draft") update that can never overwrite a
> changed row. No publish step exists — a sudoku bank item's final state is
> approval; the server picks approved puzzles per unlocked size (PRD §5.12),
> so scheduling has no meaning here. No migrations were needed:
> sudoku_puzzles already exists (serial id, payload/solution jsonb, status)
> with deny-all RLS, the RLS verifier covers it, and record_game_result
> already validates puzzle_id against approved rows and enforces the 3-solve
> unlock gates. Sudoku review renders each grid in ASCII with box separators
> for the founder's checklist. Tests (+54): engine geometry/conflicts/
> completion/solver caps/schema rejections, seeded generation (determinism,
> tier windows, uniqueness for all three sizes, no cross-run duplicates),
> validation reports, import skip/refuse/insert against a mocked Supabase
> client, review parsing/rendering/flags. Live CLI smoke: generated 2×4×4
> drafts to a temp dir, sudoku:validate passed, drafts inspected and the temp
> dir deleted; the drafts/ directory stays empty for the P4.6 seed batch.
> Gates: 1061 tests (was 1007), typecheck, eslint, prettier (the four
> pre-existing unformatted files are untouched user work), next build green.
- [x] P4.2 Logic Grid: payload schema (categories, items, MSA clues, unique
      solution), constraint-checker (every clue holds; solution unique),
      authoring + validation + import scripts; lib/game/logic-grid.ts + tests.

> P4.2 notes: the pure engine (lib/game/logic-grid.ts) keeps the bank shape —
> payload {title, categories[≤size]{label, items[size]}, clues[{text,
> relation}]} plus solution rows (one exact permutation per non-primary
> category: solution[c-1][i] = j means item i of category c belongs to primary
> item j; primary is category 0). Every clue carries two faces: the authored
> MSA `text` players read and the founder reviews, and a machine-checkable
> `relation` — four kinds, per the confirmed scope: is/isNot (a non-primary
> item fixed to/excluded from a primary item) and together/apart (two items of
> two different categories share/differ in their primary). clueHolds evaluates
> one relation with index guards; the constraint-checker proves the two PRD §6
> requirements cheaply and exactly: allCluesHold (schema-level — every clue
> holds on the stored solution) and countSolutions — an exhaustive enumeration
> of the whole size!^(size-1) assignment space (36 for 3×3, 13,824 for 4×4) up
> to a cap of 2, so hasUniqueSolution ≡ count = 1 is a proof, not a heuristic.
> Schemas pin sizes 3|4, category count = item count = size, globally unique
> trimmed labels/items, the clue window 3–9 (3×3) / 4–16 (4×4), relation index
> ranges (categories 1..size-1; the two categories of together/apart must
> differ, killing degenerate clues), unique trimmed clue texts, and
> permutation-shaped solutions; uniqueness stays script-level, mirroring
> P4.1. LOGIC_XP_REWARD pins PRD §5.7's per-puzzle values (3×3 = 50, 4×4 =
> 90) and import stamps them on every row — record_game_result already reads
> that column. Pipeline in scripts/logic-grid/ mirrors P4.1 with an authoring
> step instead of a generator (confirmed decision: scaffold + hand authoring,
> no OpenRouter): logic-grid:new scaffolds a <uuid>.json template whose empty
> clue texts deliberately fail validation, so an unfilled draft can never be
> imported; logic-grid:validate adds the exhaustive uniqueness proof and
> cross-file duplicate id/solution/payload detection; logic-grid:import
> fingerprints drafts by (size, payload, solution), refuses the whole run
> against any identical approved row, skips already-banked drafts, and inserts
> one all-draft batch through the service-role key (reusing the daily
> pipeline's env/key validator); logic-grid:review lists drafts with
> categories, clues (text + relation kind), and the full solved assignment,
> and approves one-by-one with three explicit confirm flags (MSA quality,
> human solvability, cultural fit + text-relation agreement), draft→approved
> only, guarded by an .eq("status","draft") update. No migrations: logic_puzzles
> exists (serial id, size, payload, solution, xp_reward, status) with deny-all
> RLS and verifier coverage. Tests (+49): per-kind clue evaluation, mixed-kind
> uniqueness/ambiguity/contradiction proofs in both sizes, permutation and
> schema rejections, scaffold deliberately-invalid → authored-valid flow,
> validation reports, mocked-Supabase import with xp_reward stamping, review
> parsing/rendering/flags. Live CLI smoke: scaffolded a template (validate
> failed with the expected empty-text issues), validated a fully authored
> 3×3 (passed), temp dir deleted; drafts/ stays empty for the P4.6 seed batch.
> Gates: 1110 tests (was 1061), typecheck, eslint, prettier, next build green.
- [x] P4.3 Speed Blitz bank: question types (arithmetic, sequences,
      odd-one-out, patterns) with difficulty tiers; a validation script that
      recomputes each answer independently; lib/game/speed-blitz.ts (scoring,
      combo, tier ladder, 90s window) + tests.

> P4.3 notes: lib/game/speed-blitz.ts owns the question-bank content layer
> only — the "scoring, combo, tier ladder, 90s window" half of this task line
> already shipped in P2.1's lib/progression/speed-blitz.ts (applyBlitzAnswer,
> getBlitzTierForCombo, BLITZ_RUN_DURATION_MS, resolveBlitzWeekStart) and is
> deliberately not duplicated. Four question types, all four-option
> multiple-choice per the confirmed product decision: arithmetic (a op b with
> the display glyphs + − × ÷), sequence (an arithmetic/geometric rule with a
> «؟» hole), odd_one_out (four words whose machine categories form exactly one
> 3+1 split), pattern (a repeating cycle; the next item is the answer). Every
> question is dual-face (the P4.2 pattern): an MSA display prompt and options
> players and the founder see, plus machine metadata the checker verifies —
> recomputeAnswer derives the correct answer from the metadata alone (null for
> a negative subtraction, an inexact division, or an undetermined category
> split), and the validation script requires stored answer == recomputed
> (PRD §6's "no trusted author answer"). Because record_blitz_answer compares
> p_answer text byte-for-byte, the answer must be the exact text of one
> option; the schema enforces membership, four distinct options, non-empty
> texts, Western digits only (Arabic-Indic numerals rejected per the
> arabic-rtl rule), type == payload.kind, missingIndex inside the shown terms,
> distinct cycle entries, and the 3+1 split. Tier windows are pinned per type
> — BLITZ_ARITHMETIC_TIER_RULES (tier 1 +/− 2–12; tier 2 +/− 10–60 and × 2–9;
> tier 3 × 6–15 and ÷ with quotient/divisor 3–12, unused ops carrying empty
> windows), BLITZ_SEQUENCE_TIER_RULES (arithmetic start/step windows per tier,
> tier 3 adds geometric start 2–5 ratio 2–3), BLITZ_PATTERN_TIER_RULES (cycle
> length 2 / 2–3 / 3–4), and BLITZ_ODD_ONE_OUT_CATEGORY_TIERS (twelve Arabic
> category labels mapped to tiers; the categories are machine metadata never
> displayed) — and blitzTierMatchesDifficulty is the pure proof the validator
> runs. Pipeline in scripts/speed-blitz/ mirrors P4.1: a seeded generator
> (injectable RandomSource; planGeneration splits perTier across tiers/types
> with the remainder to the earlier types; Arabic word pools per registered
> category, ready-made pattern cycles, plausible distractors derived from the
> operands and rules) writing one <uuid>.json per question with content dedupe
> by (type, tier, payload, answer); validation adds the recompute proof, the
> tier proof, and cross-file duplicate id/content detection; import
> fingerprints the same way, refuses the whole run against any identical
> approved row, skips already-banked drafts, and inserts one all-draft batch
> of exact blitz_questions rows (type, tier, payload, answer, status — the
> serial id is the database's) through the service-role key (the daily
> pipeline's env/key validator reused); review lists prompt, options, machine
> metadata, and the recomputed answer, and approves one-by-one with three
> explicit confirm flags (MSA quality; text-metadata agreement + mental
> solvability + unambiguous distractors; cultural fit + tier agreement),
> draft→approved only, guarded by an .eq("status","draft") update. No
> migrations: blitz_questions exists (serial id, free-text type, tier check
> 1–3, payload jsonb, answer text, status) with deny-all RLS and verifier
> coverage; /api/games/speed-blitz/start already serves id/tier/payload
> without answers and record_blitz_answer already scores by tier with the
> founder-approved 3/6 ladder — the bank feeds them as-is, and P5.5's UI will
> render prompt + four options and post the chosen option's text verbatim.
> Tests (+61): per-type recomputation and degenerate-input nulls, schema
> rejections (type/kind mismatch, duplicate options, answer membership,
> Arabic-Indic digits, non-3+1 splits, duplicate cycle entries), tier-window
> accepts/refusals for all four types, seeded generation determinism (ids
> excluded — randomUUID is per-run), tier-window compliance, within-batch
> uniqueness, wx idempotent re-runs, validation reports, mocked-Supabase
> import, review parsing/rendering/flags. Live CLI smoke: generated 12 drafts
> to a temp dir, validate passed, a tampered answer failed with both the
> recompute mismatch (expected "29") and the duplicate-UUID issue, temp dir
> deleted; drafts/ stays empty for the P4.6 seed batch (planned volume 60 per
> tier = 180 questions per the confirmed decision, balanced across the four
> types). Gates: 1171 tests (was 1110), typecheck, eslint, prettier, next
> build green.
- [x] P4.4 N-Back engine: seeded symbol sequences (~25% targets), per-step
      match/no-match, session accuracy, 2→3 promotion + tests.

> P4.4 notes: pure engine in lib/game/n-back.ts (zero React/Next imports —
> verified by purity.test.ts). NBACK_SYMBOLS pins 8 visually distinct Arabic
> letters without dot-only minimal pairs (أ، ب، ج، د، س، ع، ك، م) paired with
> spoken names for P5.3 accessibility; NBACK_SESSION_STEPS = 24 and
> NBACK_STEP_DURATION_MS = 2_000 (PRD §5.14). Steps 0..N-1 act as warm-up
> stimuli; the remaining 24−N steps (22 for 2-Back, 21 for 3-Back) accept one
> match/no_match decision each via submitNBackDecision, while advanceNBackStep
> leaves unanswered steps null (timeouts do not increment decisions — matching
> accuracy = (hits + correctRejections) / decisions and PRD §5.11's ≥ 10
> decision leaderboard gate). generateNBackSequence reuses shuffle/RandomSource
> (lib/game/shuffle) and guarantees exact target counts (default 6 = 25% of 24
> steps, 27.3%/28.6% of decisions) with zero accidental matches on non-targets
> even under degenerate RNGs. calculateNBackAccuracy matches Postgres
> round(correct * 100 / decisions, 2) (0 when decisions = 0);
> toNBackFinishPayload emits { level, correct, decisions } matching
> nBackFinishSchema (null while playing or at 0 decisions). 2→3 promotion
> helpers (resolveUnlockedNBackLevel, isNBackLevelUnlocked,
> doesSessionQualifyForPromotion, evaluateNBackPromotion) reuse
> resolveNBackLevel and constants from lib/progression/adaptive.ts. Tests (+29):
> sequence determinism, target counts, RNG validation, warm-up/lock/timeout
> transitions, signal-detection outcomes, SQL-parity accuracy, finish payload
> schema validation, and cumulative 2→3 promotion. Gates: 1200 tests (was 1171),
> typecheck, eslint, prettier (on touched files), and next build green.
- [x] P4.5 Reverse-recall engine: display/hide timing model, reverse-input
      check, length progression, 3 lives + tests.

> P4.5 notes: pure engine in lib/game/reverse-recall.ts (zero React/Next
> imports — verified by purity.test.ts). Reuses the pinned adaptive constants
> and helpers from lib/progression/adaptive.ts (start 3, cap 9, 3 lives,
> 600 ms/digit with 1,500 ms floor via reverseRecallDisplayMs and
> nextReverseRecallLength) plus RandomSource from lib/game/shuffle.ts. Timing
> model provides getReverseRecallDisplayMs, getRemainingReverseRecallDisplayMs,
> isReverseRecallDisplayElapsed, and the display→input transition
> hideReverseRecallSequence. generateReverseRecallSequence produces 0–9 digit
> sequences with no adjacent duplicates (sequence[i] !== sequence[i−1]).
> Keypad buffer helpers (appendReverseRecallDigit, backspaceReverseRecallDigit,
> clearReverseRecallInput) and isReverseRecallMatch enforce exact reverse-order
> checks; submitReverseRecallInput advances length +1 on success (repeating
> length 9 at the cap with levelsCompleted capped at 6 so best_length ===
> levels_completed + 3 holds for reverseRecallFinishSchema) and deducts 1 life
> on mistakes (repeating the same length with a fresh sequence until 0 lives
> transitions to game_over). toReverseRecallFinishPayload returns null while
> playing and { levels_completed, best_length } on game_over (incl. 0-success
> runs: { 0, 3 }). Tests (+24): timing/floor boundaries, sequence determinism
> and non-adjacency, keypad buffer guards, reverse check, 3→9 progression and
> cap-9 repeat, 3-life loss path, schema validation, and post-game-over no-ops.
> Gates: 1224 tests (was 1200), typecheck, eslint, prettier (on touched files),
> and next build green.
- [x] P4.6 Seed approved content: ≥ 20 sudoku puzzles per size, ≥ 10 logic
      puzzles, ≥ 120 blitz questions (≥ 40 per tier) — human review mandatory
      (PRD §6); never generated during gameplay.

> P4.6 notes: seeded and human-reviewed all three Phase 2 banks offline via
> their generation/authoring, validation, import, and review pipelines:
> 63 Mini Sudoku puzzles (21 per size 4×4 / 6×6 / 9×9, 7 per difficulty 1–3,
> unique solutions proven via countSolutions = 1), 12 original MSA Logic Grid
> puzzles (6 × 3×3 IDs 3–8 at xp_reward 50 and 6 × 4×4 IDs 9–14 at xp_reward
> 90, all clues verified on solution and proven unique via exhaustive
> countSolutions = 1), and 180 Speed Blitz questions (60 per tier 1–3, 15 of
> each of arithmetic / sequence / odd_one_out / pattern per tier, every answer
> independently recomputed and tier-validated). Imported first as draft,
> reviewed with explicit checklist sign-off, and transitioned atomically from
> draft to approved (0 drafts remaining across all three review queues; DB
> approved counts verified: sudoku 21/21/21, logic_grid 6/6, blitz 60/60/60).
> Fixed a non-identity permutation inversion bug discovered during live review
> in scripts/logic-grid/review-puzzles.ts (`formatLogicForReview` now maps
> `solution[categoryOffset].indexOf(primaryIndex)`) with regression coverage in
> review-puzzles.test.ts. verify:rls passed across all 20 tables and 5
> progression RPCs; validators, 1225 tests, typecheck, eslint, prettier on
> touched files, and next build green.

**Exit:** every engine covered by tests; banks validated and approved; the
checker rejects any bank item whose clues/answers cannot be proven.

## P5 — Game pages

- [x] P5.1 /sudoku: size gating from server unlocks; fixed vs editable cells
      (shape/weight distinction, never color-only); live conflict feedback;
      server-side final validation + result.

> P5.1 notes: pure gameplay state machine in lib/game/sudoku-board.ts (immutable
> givens, logical directional movement, undo/reset, live conflict propagation
> via findConflicts, completion/uniqueness checks, optimistic unlock helper;
> verified by 11 tests + purity.test.ts). API contract in lib/api/sudoku.ts;
> GET /api/games/sudoku/next updated from requireUser() to getSession() so
> guests play approved 4×4 puzzles instantly under a 30/min IP rate limit
> while 6×6 and 9×9 stay ADAPTIVE_LOCKED (403, remainingToNext: 3), and signed-in
> responses carry the unlocks summary (`unlocked`, `solves`, `remainingToNext`)
> without ever exposing `solution`. POST /api/games/sudoku/submit stays
> session-guarded (`401` for guests; guest completions verify locally via
> isSudokuBoardValidComplete). Client hooks in lib/sudoku/ (fetchSudokuNext,
> useSudokuNext keyed by userId/size/round with infinite staleTime,
> useSudokuSubmit invalidating `me` and `leaderboards/sudoku`, plus
> clearSudokuSessionCache wired into sign-in/sign-up/sign-out). UI in
> app/sudoku/page.tsx + components/sudoku/ (SudokuSurface, SudokuSizeSelector
> with lock icon + Arabic singular/dual/plural remaining solves, SudokuBoard
> with RTL logical 2×2/2×3/3×3 box dividers, weight+surface fixed vs editable
> cells, corner dot + destructive ring + status banner for conflicts, RTL arrow
> + digit keyboard navigation, SudokuKeypad with ≥44px targets,
> SudokuResultState showing XP/streak/challenge/achievements/newly unlocked
> size or GuestSavePrompt, plus loading/error/empty/repeat states). Live browser
> QA on production build: guest 4×4 play/conflict/keyboard/320px & 360px zero
> overflow/win with 0 submit POSTs; signed-in 3× 4×4 solves unlocking 6×6 live
> (+40 XP each, `البداية`), 6×6 2×3 board + solve (+80 XP, `sudoku_6x6`),
> verified on /api/me & /profile — throwaway user cascade-deleted afterward.
> Gates: 1243 tests (85 files), typecheck, eslint, prettier on touched files,
> verify:rls (20 tables + 5 RPCs), physical-utility grep, and next build green.
- [x] P5.2 /logic-grid: puzzle picker; interactive association tables with
      tri-state cells, fully editable before submit; clue-violation hints;
      server-side acceptance.

> P5.2 notes: pure interactive board engine in lib/game/logic-grid-board.ts
> (pair geometry, tri-state unknown → yes → no cycling, undo/reset, live
> clue-violation evaluation across all 4 relation kinds incl. third-category
> transitive hints, structural row/col and cross-table conflict checks,
> primary mapping extraction matching logic_puzzles.solution, and completion
> verification; covered by 9 tests + purity.test.ts). Shared payload checks
> extracted in lib/game/logic-grid.ts and reused in lib/api/logic.ts without
> exposing `solution`. GET /api/games/logic/next updated from requireUser() to
> getSession() so guests play instantly under a 30/min IP rate limit while
> signed-in players prefer unsolved puzzles and receive `catalog` solved
> indicators and optional `?id=` selection (10 route tests); POST /api/games/
> logic/submit stays session-guarded (canonical JSON equality against stored
> unique solution before record_game_result). Client data layer in lib/logic/
> (fetchLogicNext with 3 contract tests, useLogicNext keyed by user/size/id/
> round with infinite staleTime, useLogicSubmit invalidating me + leaderboards/
> logic_grid + stale logic-next, and clearLogicSessionCache wired into
> sign-in/sign-up/sign-out). UI in app/logic-grid/page.tsx + components/
> logic-grid/ (LogicSurface, LogicPuzzlePicker with size filter + catalog
> dialog showing XP & solved status, LogicCluesList with live violation
> indicators, LogicPairTable with semantic headers, ≥44px targets, shape+tint
> tri-states, corner conflict dots, RTL arrow-key navigation, and
> motion-safe:duration-150 reduced-motion fallback, plus LogicResultState and
> loading/error/empty/repeat states). Live browser QA on production build:
> guest picker/cycling/undo/reset/clue-violation/structural-conflict/keyboard/
> 320px & 360px & 1280px zero overflow (all 96 4×4 cells ≥44px)/win with 0
> submit POSTs and v2-only localStorage; signed-in 3×3 solve (+50 XP,
> `البداية`) updating `تم حلّه` badge + 4×4 solve (+90 XP, `logic_first_4cat`
> `منطقي بارع`) verified on /api/me + live 400 SOLUTION_MISMATCH rejection,
> then throwaway user cascade-deleted (0 rows remain). Reduced-motion check
> verified transition-duration 0s. Gates: 1259 tests (87 files), typecheck,
> eslint, prettier on touched files, verify:rls (20 tables + 5 RPCs),
> physical-utility/digit greps, and next build green.
- [x] P5.3 /n-back: sequential symbols, timed match/no-match controls, session
      end + accuracy result.

> P5.3 notes: API contract in lib/api/n-back.ts + session-guarded GET
> /api/games/n-back/state (401 for guests, reads game_progress + game_results
> mode='2' to expose exact 0/3..2/3 qualifying >=80% progress toward 3-Back
> without touching /api/me or record_game_result; 5 route tests). Client layer
> in lib/n-back/ (fetchNBackState with 3 contract tests, useNBackState disabled
> for guests, useNBackFinish invalidating me + nback-state + leaderboards/n_back,
> and clearNBackSessionCache wired into sign-in/sign-up/sign-out). UI in
> app/n-back/page.tsx + components/n-back/ (NBackSurface, NBackLevelSelector
> with lock icon + Arabic singular/dual/plural remaining sessions,
> NBackStartState with server stats/skeleton/error-retry or GuestSavePrompt and
> RTL step preview, NBackPlayStage with 24-step 2s cadence, warm-up lock on
> steps 0..N-1, spoken NBACK_SYMBOL_NAMES aria-live region, GPU-only
> scale/opacity step transition + 2s scaleX countdown with reduced-motion
> fallbacks, zero animation on 1/2/click responses, and NBackResultState with
> signal-detection breakdown, 0-decision & <10-decision guards, XP/streak/
> challenge/achievements, and 2->3 promotion). Live browser QA on production
> build: guest 320px/360px/1280px zero overflow, >=44px targets, keyboard 1/2
> + click play to 100% with 0 finish POSTs and v2-only localStorage,
> prefers-reduced-motion static timer verified; signed-in 0-decision guard +
> 3x 2-Back qualifying sessions (135 XP each, Monday daily challenge +50 XP,
> البداية, live 2->3 promotion alert + reload persistence) + 3-Back session
> (130 XP, ثلاثي الأبعاد nback_3back_80, 585 XP total, /api/me & /profile
> verified) — throwaway user cascade-deleted afterward (0 rows remain).
> Review-animations verdict: approve; Hallmark sloplint + accessibility Tab
> walk (:focus-visible=true on all stops, spoken aria-live, 0 console/page
> errors) passed. Gates: 1267 tests (89 files), typecheck, eslint, prettier on
> touched files, verify:rls (20 tables + 5 RPCs), physical-utility/digit greps,
> and next build green.
- [x] P5.4 /reverse-recall: display → hide → reverse keypad input; length
      growth; lives; result.

> P5.4 notes: Server progress helper `getReverseRecallProgress` added in
> lib/api/me.ts (+ unit test in lib/api/me.test.ts) reading `plays` and
> `bestLength` from GET /api/me; client finish mutation `useReverseRecallFinish`
> in lib/hooks/use-reverse-recall-finish.ts posts once to POST
> /api/games/reverse-recall/finish (`retry: false`) and invalidates `me` +
> `leaderboards/reverse_recall`. UI in app/reverse-recall/page.tsx +
> components/reverse-recall/ (ReverseRecallSurface, ReverseRecallStartState with
> server stats/skeleton/error-retry or GuestSavePrompt + RTL 3-digit sequence/
> reverse visual demo + 5 MSA rules, ReverseRecallPlayStage with timed
> `max(1500, 600 × length)` ms display window, GPU-only scale/opacity stimulus
> entrance and linear scaleX countdown bar with `prefers-reduced-motion` static
> fallback, non-leaking `aria-live` announcements, editable RTL input slots,
> 2×5 `0–9` keypad + حذف/مسح الكل/إرسال + desktop keyboard `0–9`/Backspace/
> Escape/Enter, ReverseRecallResultState with reached length, completed levels,
> final-round comparison with Check/X shape+tint indicators, XP/streak/daily-
> challenge/milestones/achievements or GuestSavePrompt, and ReverseRecallScreen).
> Live QA on http://localhost:3000/reverse-recall: guest 320px/360px/1280px
> zero overflow, >=44px tap targets, keypad & keyboard play through length 5
> and 3-life loss to game_over with 0 finish POSTs, v2-only localStorage
> verified in Chrome, `prefers-reduced-motion: reduce` static fallback verified,
> Tab `:focus-visible` confirmed, and signed-in 2-session Supabase flow
> (length 5 = +70 XP + البداية + reload persistence, then 0-success length 3 =
> +50 XP, plays 2 / best 5, sign-out) verified — throwaway user cascade-deleted
> afterward (0 qa-rev-* rows remain). Review-animations: approved; Hallmark
> sloplint --render: 0 FAIL, 0 WARN, 2 DISMISSED (F18 shared header button);
> Gates: 1268 tests (89 files), typecheck, eslint, prettier on touched files,
> verify:rls (20 tables + 5 RPCs), physical-utility grep, and next build green.
- [x] P5.5 /speed-blitz: dedicated page for the home card — 90s timer,
      continuous questions, per-answer ack with live score + combo, end screen
      with rewards + weekly leaderboard + personal best.

> P5.5 notes: Pure client run state machine, tier-bucket sequencing, ceiling
> m:ss countdown formatter, and RTL prompt display parser in
> `lib/game/speed-blitz-run.ts` (zero React/Next imports — verified by
> `purity.test.ts`; 8 tests). API contracts & shared DB bank helper in
> `lib/api/speed-blitz.ts` and `lib/api/speed-blitz-bank.ts`: `sanitizeBlitzQuestionPayload`
> strips internal validation metadata (`a`, `b`, `op`, `rule`, `missingIndex`,
> `termsCount`, `categories`, `cycle`, `shownCount`) from `start` and guest
> responses (`routes.test.ts` updated); `getSpeedBlitzProgress` added to
> `lib/api/me.ts`. New routes: session-guarded `GET /api/games/speed-blitz/state`
> (today's run count / 12 cap, current-week best closed score, all-time
> personal best) and stateless HMAC-SHA256 guest play routes
> (`POST /api/games/speed-blitz/guest/start` + `guest/answer`, signed with
> `BETTER_AUTH_SECRET`, IP rate-limited, zero DB writes, zero leaked
> answers; 7 route tests in `guest-state.test.ts`). Client query/mutation
> layer in `lib/speed-blitz/` (`fetchBlitzState` + 5 contract tests,
> `useBlitzState` keyed by Riyadh day, `useBlitzStart`, `useBlitzAnswer`,
> `useBlitzFinish` invalidating `me`, `blitz-state`, and `leaderboards/speed_blitz`,
> plus `clearBlitzSessionCache` wired into sign-in/sign-up/sign-out). Reusable
> `LeaderboardPanel` (`components/leaderboards/leaderboard-panel.tsx`)
> renders DB-backed top-20 rows without medal hues and highlights the
> signed-in player's row in soft indigo. UI in `app/speed-blitz/page.tsx` +
> `components/speed-blitz/` (`BlitzSurface`, `BlitzStartState`, `BlitzPlayStage`
> with monotonic `performance.now()` 90s timer, GPU `scaleX` linear bar with
> `prefers-reduced-motion` fallback, `<bdi>`-isolated arithmetic expressions,
> RTL sequence/pattern tokens, and `1–4` keyboard + ≥ 44px touch buttons,
> `BlitzResultState`, and `SpeedBlitzScreen` serializing any in-flight answer
> before closing). Live browser QA on `http://localhost:3000/speed-blitz`:
> verified `320px`/`360px`/`1280px` zero overflow, `:focus-visible` Tab rings,
> guest 90s monotonic timer across answers + clicks/keys `1–4` with 0
> `finish` POSTs, and signed-in 2-run Supabase flow (score `42` max combo `10`
> → `+29 XP`, `البداية` & `كومبو 10`, weekly leaderboard + reload persistence
> `11 من 12`, then score `6` → `+1 XP`, `total_xp: 30`), followed by cascade
> deletion of the throwaway QA user (`0` `blitz_runs` remain).
> `review-animations`: approve; Hallmark `sloplint --render`: 0 FAIL, 0 WARN,
> 2 DISMISSED (F18 shared header button); Gates: 1290 tests (92 files),
> typecheck, eslint, prettier on touched files, `verify:rls` (20 tables +
> 5 RPCs), physical-utility grep, and `next build` green.
- [x] P5.6 Per-game leaderboard views (DB-backed) on each game page. Motion
      tasks invoke review-animations. **Skill:** accessibility (a11y gate).

> P5.6 notes: Centralized per-game leaderboard configuration, ungated category
> tab metadata (`sudoku` 4×4/6×6/9×9, `logic_grid` 3×3/4×4, `n_back` 2/3-Back),
> and MSA Arabic count/accuracy metric formatters in
> `lib/leaderboards/game-leaderboard.ts` (+ 8 unit tests in
> `game-leaderboard.test.ts`). Fixed `useMatrixFinish`
> (`lib/hooks/use-matrix-finish.ts`) to invalidate `["leaderboards", "matrix"]`
> on completion and forwarded `finishPending` in `MatrixScreen`. Installed and
> RTL-audited shadcn `Tabs` (`components/ui/tabs.tsx`: `dir="rtl"` default,
> `min-h-11` / `>=44px` triggers, `motion-safe` color transitions), upgraded
> `LeaderboardPanel` (`components/leaderboards/leaderboard-panel.tsx`: category
> tabs with mounted `role="tabpanel"` nodes matching `aria-controls`,
> `aria-live="polite"` status announcements, neutral ink-weight rows without
> medal hues, indigo self-row highlight, guest prompt + start-aligned
> `/signin?next=...` CTA, plus `embedded` variant), and built accessible
> `GameLeaderboardDialog` (`components/leaderboards/game-leaderboard-dialog.tsx`:
> `>=44px` trigger + close button, `Escape` focus return). Wired inline start +
> result leaderboards on `/matrix`, `/n-back`, `/reverse-recall`, and
> `/speed-blitz`, and header `Dialog` + post-solve result leaderboards on
> `/sudoku` and `/logic-grid` (`/daily` intentionally excluded per PRD §5.11).
> Live browser & accessibility QA (`1280×800` & `375×812`) across all 7 routes:
> zero horizontal overflow, `dir="rtl"` / `lang="ar"`, `>=44px` tabs/triggers/
> close buttons, RTL `ArrowLeft`/`ArrowRight` keyboard switching (incl. unlocked
> `3-Back` / `6×6` / `9×9` tabs while gameplay modes are locked), `Escape` focus
> return to header triggers, guest vs. signed-in Matrix game-over invalidation
> with `أنت` highlight (`0` remaining QA user/result rows after cascade delete),
> zero console/page errors on clean reload; Gates: `1298` tests (`93` files),
> `typecheck`, `eslint`, `prettier --check`, `verify:rls`, `impeccable detect`
> (`[]`), physical-utility grep, and `next build` green.

**Exit:** all five games playable end-to-end signed-in (recorded, XP awarded,
visible on the profile) and as guests (nothing persisted); loading/error/empty
states; RTL/mobile/a11y gates pass.

## P6 — Home & Brain Challenge area

- [x] P6.1 Game-card grid: seven individual cards (لغز اليوم، ذاكرة المصفوفة،
      سودوكو، ألغاز منطقية، N-Back، الاستدعاء العكسي، التحدّي السريع), each
      linking to its page; dedicated Weekend Speed Blitz card styling.

> P6.1 notes: Pure catalog and server-progress formatting in
> `lib/home/game-cards.ts` (+ 4 tests in `game-cards.test.ts`), backed by a
> shared `getGameProgress` helper in `lib/api/me.ts`. Built
> `GameCardsGrid` (`components/home/game-cards-grid.tsx`) inside a
> `تحديات الدماغ` section on `app/page.tsx` with 7 full-card RTL `<Link>`
> targets (`>= 44px`), moon-sand cards with indigo chevrons (`rtl:-scale-x-100`),
> a dedicated accent-forward `sm:col-span-2` Weekend Speed Blitz card
> (`border-primary/45 bg-primary/5`, indigo title, `<ZapIcon /> 90 ثانية` badge),
> static format tags by default, and live `GET /api/me` best/solve lines once
> signed in. Deleted the superseded `components/matrix-entry-card.tsx`.
> Live browser & RTL QA on production build: desktop (`1280×800`) and mobile
> (`320px`–`412px`) zero horizontal overflow, `>= 44px` full-card tap targets,
> keyboard `Tab` `:focus-visible` walk and click navigation verified across all
> 7 routes (`/daily`..`/speed-blitz`), signed-in Matrix run updating `ذاكرة
> المصفوفة` to `أفضل مستوى: 1` from `GET /api/me` across reloads and reverting
> on sign-out (throwaway QA account cascade-deleted afterward, `0` rows
> remaining). Gates: `1302` tests (`94` files), `typecheck`, `eslint`,
> `prettier --check` on touched files, `impeccable detect` (`[]`),
> `verify:rls` (20 tables + 5 RPCs), `failure-states.mjs` (0 fails),
> physical-utility grep, and `next build` green. (`perf-lab.mjs`: `/` LCP
> `1096ms` < 2.5s, CLS `0.016` <= 0.1; note Phase 1's 150 KB JS budget check in
> `perf-lab.mjs` reflects the shared root layout auth/query libraries added in
> P1–P3 and remains for P9.4.)
- [x] P6.2 Leaderboard section in the Brain Challenge area: Speed Blitz weekly
      + category tabs, genuine DB data only; guests see sign-in prompts.

> P6.2 notes: Added `DEFAULT_HOME_LEADERBOARD_GAME` (`speed_blitz`),
> `HOME_LEADERBOARD_TABS`, and `resolveHomeLeaderboardGame` to
> `lib/leaderboards/game-leaderboard.ts` (+ 2 unit tests in
> `game-leaderboard.test.ts`). Extended `LeaderboardPanel`
> (`components/leaderboards/leaderboard-panel.tsx`) with optional
> `sessionPending`, `signInNext`, and `headingAs` props, and flattened card
> row dividers/empty state (`EmptyMedia` without the icon tile box, no
> nested card borders on `variant="card"`). Built `HomeLeaderboardSection`
> (`components/home/home-leaderboard-section.tsx`) inside `تحديات الدماغ` on
> `app/page.tsx`: RTL `Tabs` defaulting to `التحدّي السريع` (weekly) with
> responsive 2×3 / 3×2 grid tabs for all 6 leaderboard games, mounted
> `role="tabpanel"` containers matching `aria-controls`, lazy per-tab queries
> via `useLeaderboard` + `LeaderboardPanel` category sub-tabs (`4×4`/`6×6`/
> `9×9`, `3×3`/`4×4`, `2-Back`/`3-Back`), `signInNext="/"` guest prompts, and
> soft-indigo `أنت` self-row highlights. Live browser & DB verification on
> production build (`next start`): 2 temporary QA accounts seeded via real
> API routes across all 6 leaderboard games and cascade-deleted afterward
> (`0` users / `0` `game_results` remaining); verified guest + signed-in
> states, `/signin?next=/` round-trip, all 6 game tabs and category
> sub-tabs, RTL `ArrowLeft` keyboard switching with `:focus-visible`, `>= 44px`
> targets, `320px`/`360px`/`1280px` zero overflow, v2-only `localStorage`,
> and zero console/page errors. Gates: `1304` tests (`94` files),
> `typecheck`, `eslint`, `prettier --check`, `impeccable detect` (static `[]`
> & live desktop/mobile `[]`), `verify:rls` (20 tables + 5 RPCs),
> `failure-states.mjs` (0 fails), physical-utility grep, and `next build`
> green. (`perf-lab.mjs`: `/` LCP `1136ms` < 2.5s, CLS `0.016` <= 0.1;
> shared P1–P3 JS floor remains for P9.4.)
- [x] P6.3 Streak/profile strip server-driven.

> P6.3 notes: Fixed stale day-boundary projection in `buildMeResponse`
> (`lib/api/me.ts`, + 2 tests in `me.test.ts`) so `GET /api/me` zeros expired
> `streak.current` (when `streak_last_day` is older than Riyadh yesterday) and
> stale `xp.today` (when `xp_day !== today`) while preserving `streak.best` and
> `xp.total`. Added pure strip state/formatting helpers in
> `lib/home/profile-strip.ts` (+ 16 unit tests in `profile-strip.test.ts`),
> reusing `HOME_GAME_CARDS` for all 7 Daily Challenge routes/titles. Built
> `ProfileStreakStrip` (`components/home/profile-streak-strip.tsx`) on
> `app/page.tsx` and deleted the superseded `components/streak-card.tsx`;
> updated `components/streak-summary.tsx` zero-streak copy for Phase 2
> («أنهِ أيّ تحدٍّ اليوم لتبدأها.»). Signed-in users see display name, rank
> badge, `/profile` link, current/best streak, RTL width-based XP progress bar
> toward the next rank, today's XP, and today's Daily Challenge link with live
> `pending`/`done` status; guests see `<GuestSavePrompt />` + `/signin?next=/`;
> retryable `/api/me` errors surface an Arabic `Alert` with `أعد المحاولة`
> instead of trapping on a skeleton. Live browser & DB verification on
> production build (`next start`): temporary QA account signed up via real
> Better Auth, verified initial state (`مبتدئ`, `0 / 300`, `قيد الانتظار`),
> completed `/api/games/matrix/finish` + `/api/games/n-back/finish`, verified
> reloaded strip (`225 / 300`, streak `1`, `مكتمل (+50 نقطة)`), `/api/me` 500
> retry recovery, sign-out revert, `>= 44px` tap targets, `320px`/`360px`/
> `412px`/`1280px` zero overflow, `:focus-visible` keyboard Tab walk,
> `prefers-reduced-motion`, and cascade cleanup (`0` QA rows remaining).
> Gates: `1322` tests (`95` files), `typecheck`, `eslint`, `prettier --check`,
> `impeccable detect` (static `[]` & live desktop/mobile `--no-advisory` `[]`),
> `verify:rls` (20 tables + 5 RPCs), `failure-states.mjs` (0 fails),
> physical-utility grep, and `next build` green. (`perf-lab.mjs`: `/` LCP
> `1164ms` < 2.5s, CLS `0.003` <= 0.1; shared P1–P3 JS floor remains for
> P9.4.)

**Exit:** every card navigates correctly; leaderboards verified against seeded
accounts (no mock or static entries); RTL/overflow clean.

## P7 — Copy pass (pinned replacements)

- [x] P7.1 Home hero → «تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى».

> P7.1 notes: Updated the home hero subtitle in `app/page.tsx` to
> `تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى` (exact PRD §2/§5.18
> string without trailing period, removing the Phase 1 `، بلا تسجيل.` clause).
> Verified live on the production build (`next start`) at `320px`, `360px`, and
> `1280px` with zero horizontal overflow, unclipped diacritics, and
> `failure-states.mjs` passing (`0 FAIL`).

- [x] P7.2 lib/disclaimer.ts → «مدارك منصّة عربية مجانية للتحدّي الذهني اليومي
      القصير»; footer + About consume the shared constant; remove every
      occurrence of the retired disclaimer sentence (incl. the copy-audit test
      pin and the arabic-rtl skill doc).

> P7.2 notes: Updated `MADARIK_DISCLAIMER` in `lib/disclaimer.ts` to the
> PRD §2/§5.18 pinned platform description (`مدارك منصّة عربية مجانية للتحدّي
> الذهني اليومي القصير`) while preserving the export and module path consumed by
> `components/site-footer.tsx` and `app/about/page.tsx`. Removed the retired
> disclaimer sentence from `lib/copy/copy-audit.test.ts` (updating
> `PRD_DISCLAIMER` to match byte-for-byte; full zero-tolerance rewrite stays in
> P7.4) and `.opencode/skills/arabic-rtl/SKILL.md` (keeping `docs/PRD.md` §2's
> banned-string specification intact). Verified live on `/` and `/about` (`320px`/
> `360px`/`1280px` RTL, zero overflow, footer & About boxed statement identical,
> 0 console/page errors); `impeccable detect --json --changed` (`[]`), retired
> sentence grep (`0` matches in `app/`, `components/`, `lib/`, `scripts/`,
> `.opencode/`), physical-utility grep (0 new matches), `prettier --check`,
> `typecheck`, `eslint`, `1322` tests (`95` files), and `next build` green.
- [x] P7.3 Remove/revise every «بلا تسجيل» claim (root/daily/matrix/about
      metadata + About body); rewrite About's data section for accounts, DB
      sync, and privacy.

> P7.3 notes: Root metadata in `app/layout.tsx` (`description` + `openGraph.description`)
> now consumes `MADARIK_DISCLAIMER` per PRD §5.18; `app/matrix/page.tsx` metadata
> drops `، بلا تسجيل.`; `app/daily/page.tsx` metadata verified already clean;
> `app/about/page.tsx` metadata and body rewritten for Phase 2 (all 7 games,
> guest play vs. Better Auth accounts synced to the database, minimal profile
> fields, server-verified sessions, server-side solutions, browser storage
> limited to `anonId`/UI prefs + one-time Phase 1 import, and cookie-free
> anonymous analytics unchanged by sign-in). Verified live on `next start`
> across `/`, `/daily`, `/matrix`, `/about` (`description`/`og:description`
> tags, `<bdi>` wrapping on `16`/`N-Back`/`90`, 6-stop `:focus-visible` Tab
> walk, zero horizontal overflow at `320px`/`360px`/`1280px`, 0 console/page
> errors), `impeccable detect --json --changed` (`[]`), and `failure-states.mjs`
> (`0 FAIL`).

- [x] P7.4 copy-audit test rewrite: claim vocabulary becomes zero-tolerance
      (there is no carrier line anymore), the new description is pinned
      byte-for-byte, and the shared constant stays mandatory on footer/About.

> P7.4 notes: Rewrote `lib/copy/copy-audit.test.ts` (5 tests): removed the
> Phase 1 carrier-line exemption so `FORBIDDEN_CLAIM_PATTERN` is zero-tolerance
> across `app/`, `components/`, and `lib/`, added a zero-tolerance check for
> retired no-sign-up wording (`/بلا\s+تسجيل/`), pinned `MADARIK_DISCLAIMER` and
> `app/page.tsx`'s home hero byte-for-byte against PRD §2/§5.18, and enforced
> `MADARIK_DISCLAIMER` usage without inline duplication across
> `components/site-footer.tsx`, `app/about/page.tsx`, and `app/layout.tsx`.
> Retired-string greps across `app/`, `components/`, `lib/`, `scripts/` return
> `0` matches (`RETIRED_DISCLAIMER_COUNT=0`, `RETIRED_NO_SIGNUP_COUNT=0`);
> `prettier --check`, `typecheck`, `eslint`, `1323` tests (`95` files), and
> `next build` green.

**Exit:** greps for the retired strings return zero; the pinned strings are
byte-exact; suite green.

## P8 — Profile & achievements UI

- [x] P8.1 /profile full page: rank + progress to the next rank, XP, current/
      best streak, per-game bests, achievements grid, sign out.

> P8.1 notes: Added pure profile view-model module `lib/profile/profile-view.ts`
> (+ 7 unit tests in `profile-view.test.ts`), reusing `resolveProfileIdentity`,
> `formatRankProgressDisplay`, and `formatDailyChallengeDisplay` from
> `lib/home/profile-strip.ts`, `HOME_GAME_CARDS` from `lib/home/game-cards.ts`,
> Zod-validated adaptive unlock parsing (`sudoku` 6×6/9×9, `n_back` 2/3-Back),
> and `splitArabicBidiTokens` so mixed tokens (`3-Back`, `6×6`, `80%`) render
> in natural order inside RTL prose. Extracted shared session cleanup and
> error-safe sign-out into `lib/hooks/clear-account-caches.ts` and
> `lib/hooks/use-sign-out.ts`. Built `ProfileScreen`
> (`components/profile/profile-screen.tsx`) and `app/profile/layout.tsx`
> (`Toaster` for `ImportOffer` toasts off the `/` bundle), and upgraded
> `app/profile/page.tsx` (`max-w-3xl`) with identity, rank/XP progress bar,
> daily XP cap counter, current/best streak + Daily Challenge card, 7-game
> personal bests grid, 11-achievement grid (locked = lock icon + muted surface
> + `مقفل`; unlocked = check icon + indigo soft tint + `مفتوح` + unlock date),
> retry/unauthorized error handling, and sign-out.

- [x] P8.2 Header menu polish; achievements verified live by triggering their
      unlock conditions; guests see sign-in prompts wherever data is saved.

> P8.2 notes: Polished `SiteHeader` (`components/site-header.tsx`) and
> `AccountMenu` (`components/auth/account-menu.tsx`) with `>= 44px` tap targets
> on all guest/user triggers and menu items, `DropdownMenuGroup` wrapping, live
> rank pill (`sm:`+) and rank/XP progress bar inside the dropdown (PRD §5.8),
> and error-safe `useSignOut()` (suppressing Better Auth's delayed signal and
> awaiting an immediate `refetchSession()` before clearing TanStack Query caches
> so mounted `useMe()`/`useDailyState()` observers never fire post-signout 401
> fetches). Added `ACHIEVEMENT_DEFAULTS` + `resolveAchievementTitle` to
> `lib/progression/achievements.ts`, brought `DailyResultState` and
> `MatrixGameOverState` into parity with all 5 Phase 2 result screens for
> `new_achievements`/XP/milestone/challenge badges, added the direct
> `/signin?next=/daily` CTA on `DailyResultState`, and preserved `?next=`
> across `/signin` ↔ `/signup`. Verified live on the production build
> (`next start`) against real Supabase with disposable QA accounts (cascade-
> deleted afterwards, 0 test rows remaining): guest prompts + `/profile` redirect
> across all 7 games, `ImportOffer` toast on `/profile`, live triggers for all
> 11 achievements (`first_result`, `streak_3`, `streak_7`, `streak_30` via
> 29-day `/api/import` + today's finish, `matrix_level_5`, `daily_perfect`,
> `sudoku_6x6`, `sudoku_9x9`, `logic_first_4cat`, `blitz_combo_10`,
> `nback_3back_80`), `/api/me` 500 retry, sign-out error recovery, zero
> console/page/401 errors, and `>= 44px` targets / zero overflow at
> `320px`/`360px`/`1280px`.

**Exit:** verified with a real account incl. live achievement unlocks. ✅
(2026-12-01: all 11 achievements unlocked live against Postgres, verified on
`/profile` and result screens, header menu polished, guest prompts verified on
every save-relevant surface, and all static/build/RLS gates green.)

## P9 — QA & verification

- [x] P9.1 Full gates: vitest, route tests, typecheck, eslint, prettier, build.
      **Skill:** code-review (final standards/spec pass over the Phase 2 diff).
- [x] P9.2 verify:rls extended: every new table rejects anonymous reads/writes.
- [x] P9.3 Live browser verification: auth flows, all seven games, daily
      challenge credit, XP/rank updates, leaderboards (incl. a simulated week
      rollover), guest behavior, two-browser cross-device sync.
      **Skill:** load the harness `browser` skill before any browser automation.
- [x] P9.4 Mobile RTL sweep + failure-state QA (offline, API errors, corrupt
      auth state) + a reduced-motion pass on all new motion.
      **Skill:** accessibility + systematic-debugging.
- [x] P9.5 Final docs/implementation consistency read (PRD, AGENTS, README).

> P9 closure notes (2026-12-13, completed in E10):
> - **P9.1 & code-review:** `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (Vitest node + jsdom: 153 test files, 1,628 tests), and `npm run build` (130 pages) all pass cleanly. Parallel dual-axis `code-review` (`Standards` & `Spec`) ran against HEAD and all genuine findings (in-memory `PwaInstallBanner` dismiss fallback on blocked `localStorage`, `<bdi>`/ReactNode type hardening on `GuestSavePrompt`, duplicate `aria-live` prevention in `ReverseRecallPlayStage`, deduplicated `LogicSizeFilterGroup` and `TimedCountdownStrip`/`shouldIgnoreGameShortcut`, `LivesHearts` reuse on `/roots`, and `ProfileLoadingSkeleton` module extraction) were resolved and re-verified.
> - **P9.2:** `npm run verify:rls` extended across all **27** public tables and **39** server-only RPCs (`anon` REST read/insert/update/delete + RPC probes, optional `SUPABASE_AUTHENTICATED_JWT`, plus direct PostgreSQL catalog, privilege, `SECURITY DEFINER`/`search_path = ''`, and rolled-back `SET LOCAL ROLE anon|authenticated` runtime `42501` checks via `AUTH_DATABASE_URL`).
> - **P9.3:** Headless Chromium live QA (used directly because the harness `browser` subagent returned quota `429`) exercised guest `/profile -> /signin?next=%2Fprofile`, signed-in `/signin -> /profile` (with signed Better Auth DB session cookies; live third-party Google/GitHub OAuth redirects were not triggered externally), interactive plays across Matrix, Sudoku (`4×4` solve + Sunday Daily Challenge `+50 XP`), Speed Blitz (`POST /api/games/speed-blitz/finish`), Roots (`/roots`), 6-stage Daily gauntlet (`/daily`), Word Connections (`/word-connections`), Logic Grid (`/logic-grid`), N-Back (`/n-back`), and Reverse Recall (`/reverse-recall`), live `/api/me` + `/api/leaderboards` + `/` leaderboards + `/leagues`, rolled-back weekly rollover RPC check (`xp_week_start` shifted `-7` days clears weekly board while keeping cumulative `xp` and `best_streak`), and two-browser cross-device sync (`Browser A` ↔ `Browser B`) with zero `localStorage` progress leakage and verified ephemeral user cleanup (`{"u":0,"s":0,"r":0}`).
> - **P9.4:** Against `next start -p 3100`: `scripts/qa/failure-states.mjs` (`0 FAIL / 18 PASS`, incl. `/sw.js` `/offline` fallback, `/api/*` `NetworkOnly`, API 500/404 recovery, Speed Blitz 500, Riyadh boundary, schema v2 storage audit), `scripts/qa/matrix-timer.mjs` (`0 FAIL / 9 PASS` across Matrix, N-Back, Reverse Recall, and Speed Blitz), and `scripts/qa/mobile-rtl-sweep.mjs` (`0 FAIL / 12 WARN / 15 INFO` across 15 routes × 6 viewports; the 12 warnings are intentionally horizontally scrollable `min-w-[20rem]` logic-grid tables inside `overflow-x-auto` at `320px`; `46–48px` Matrix `6×6` tiles, 24 Tab stops `:focus-visible=true`, `0` confetti canvases under `prefers-reduced-motion`). Under Slow 4G + 4x CPU (`scripts/qa/perf-lab.mjs`), all 15 routes passed CLS (`0–0.051 <= 0.1`) and INP (`88–136ms <= 200ms`); 13/15 routes passed LCP (`1128–2368ms <= 2500ms`), while `/` remains `490,573 B` gz vs the Phase 1 `150 KB` structural ceiling (`10.3`) and authenticated `/profile` (52-char synthetic UUID test email growing `248.2px -> 257.5px` on delayed Latin subset font swap after `1364–1396ms` SSR first paint) recorded `LCP 4524ms`. Phase 1 `8.3` real-device native OS share-sheet check remains manual.
> - **P9.5:** `README.md`, `tasks.md`, `tasks3.md`, `.env.example`, and GitHub Actions workflows synced against the shipped implementation and live Postgres database counts (`150` approved `puzzles`, `63` legacy `sudoku_puzzles`, `3,180` `blitz_questions`, `60` `logic_puzzles`, `18 MB` total DB size).

**Exit:** everything green; tasks.md reflects reality; no placeholders, mocks,
or dead code anywhere.

---

## Phase 1 history — complete and superseded

> Every M-section below is the finished Phase 1 record. Its scope (anonymous
> play, local-only progress, no accounts) was superseded by Phase 2 (P0–P9
> above). Where the history disagrees with the PRD, the PRD wins.

## M1 — Foundation

- [x] 1.1 Init Next.js App Router + TypeScript (strict) + Tailwind; alias `@/`.
- [x] 1.2 Add shadcn/ui, Radix primitives (dialog, toast), Lucide, Motion, canvas-confetti.
- [x] 1.3 `next/font` IBM Plex Sans Arabic + system fallback; line-height ≥ 1.6; Western digits.
- [x] 1.4 Root layout: `lang="ar" dir="rtl"`, Radix `DirectionProvider`, Arabic metadata/OG.
- [x] 1.5 Design tokens: palette, 4 difficulty colors, radii, spacing; logical-utility convention.
- [x] 1.6 App shell: header, footer with required disclaimer, safe-area, 320px+ container.
- [x] 1.7 Zod-validated env config: Supabase URL/anon key/service role, site URL, **launch date**.
- [x] 1.8 Tooling: ESLint, Prettier, `typecheck`, Vitest config, `test` script.

**Exit:** RTL shell clean at 360px; typecheck, lint, build, tests green.

## M2 — Core game logic

- [x] 2.1 Zod schemas + types: puzzle, group, difficulty 1–4, daily payload.
- [x] 2.2 Arabic normalization (tashkeel, أإآ→ا, ى→ي, ة→ه, trim) + tests.
- [x] 2.3 `validatePuzzle`: 4×4, unique words, no normalized duplicates, no word in two groups + tests.
- [x] 2.4 Riyadh date helpers: today, puzzle number from launch date, next midnight, `YYYY-MM-DD` + boundary tests (never visitor TZ).
- [x] 2.5 Daily state machine: select ≤ 4, submit, correct reveal/remove, wrong mistake, one-away, 4-mistake loss, full reveal + tests.
- [x] 2.6 Shuffle (seeded for tests) and deselect-all.
- [x] 2.7 Emoji grid builder: row per guess, RLM prefix, `m:ss` time, share text + tests.
- [x] 2.8 Streak updater (yesterday → +1, today → no change, else → 1) + best streak + tests.
- [x] 2.9 Matrix logic: level → grid size/lit count, pattern generator, lives, progression, best level + tests.
- [x] 2.10 Verify `lib/game/` has zero React/Next imports.

> 2.9 takes an explicit grid-threshold policy because PRD §5.2 does not define the
> numeric levels at which the grid grows. No threshold values were invented.

**Exit:** all pure functions covered; edge cases (boundary midnight, 3-of-4, 4th mistake) tested.

## M3 — State & persistence

- [x] 3.1 Zustand store + versioned Zod schema (`v: 1`, anonId, streak, daily record, matrix).
- [x] 3.2 Persist middleware on `madarik:v1`; parse-on-load, reset on corrupt/incompatible, migration hook.
- [x] 3.3 `anonId` via `crypto.randomUUID()` once, UUID-validated on load.
- [x] 3.4 Actions: start daily, record guess, finish daily, commit streak, record matrix play/best, reset.
- [x] 3.5 Hydration guard (no SSR mismatch); write only on real change.
- [x] 3.6 Tests: schema parse, corrupt data recovery, migration path.

**Exit:** in-progress game survives reload; broken storage resets without crashing.

## M4 — Backend & data

- [x] 4.1 Supabase: `puzzles` + `events` tables, indexes (`publish_date` unique, `anon_id, created_at`).
- [x] 4.2 RLS: no public select on either table; insert only via service role; verify with anon key.
- [x] 4.3 Server-only clients (read route, service role for events); keys absent from client bundle.
- [x] 4.4 `GET /api/daily`: resolve Riyadh date, fetch approved puzzle by `publish_date`, return `{ number, payload }`, never future, typed errors.
- [x] 4.5 Cache headers until next Riyadh midnight; no-store on error.
- [x] 4.6 `POST /api/events`: Zod discriminated union per event, reject unknown/malformed, service-role insert, 204.
- [x] 4.7 IP rate limiting on `/api/events`; 429 response; document Vercel serverless limits.
- [x] 4.8 Route tests with mocked Supabase: contract, validation, cache headers.

**Exit:** endpoints contract-tested; no public table access.

## M5 — Puzzle content pipeline

- [x] 5.1 `scripts/puzzles/` scaffold + OpenRouter (DeepSeek) prompt template, batch of 10, strict JSON.
- [x] 5.2 Generation CLI: count/difficulty args, dedupe against existing normalized words, writes `draft` files.

> 5.2 treats `--difficulty` as overall authoring guidance only because the PRD
> defines per-group levels, not a separate whole-puzzle difficulty field.
- [x] 5.3 Validation CLI: Zod + automated checks, non-zero exit, readable report.
- [x] 5.4 Import script: upsert as `draft` only; never auto-approve.
- [x] 5.5 Publish script: sequential `publish_date` from launch date, approved only, guard duplicate/future dates.

> 5.5 preserves existing future dates rather than overwriting them; future
> assignments are required for the ≥14-day buffer. Live scheduling still waits
> for the confirmed launch date (PRD §12) and reviewed, approved rows from 5.6.
- [x] 5.6 Review workflow: status transitions + the 5-point checklist from PRD §6.

> 5.6 implements the workflow only. No puzzle has been approved yet; the actual
> human review pass over the 10 drafts and the ≥60-puzzle launch stock is 5.7.
- [x] 5.7 Generate and review ≥ 60 puzzles; schedule; confirm ≥ 14-day buffer.

> 5.7 closed with founder-approved launch date 2026-11-23: 60 approved puzzles
> scheduled 2026-11-23 → 2027-01-21, 60 distinct consecutive dates (no gaps or
> duplicates, verified in SQL), today's puzzle live, and a 59-day future
> buffer. The founder explicitly approved all 60 puzzles as reviewed; weaker
> puzzles can still be replaced later via re-review before their date arrives.
- [x] 5.8 Script tests: rejects wrong counts, duplicates, normalized collisions.

**Exit:** ≥ 60 approved puzzles seeded with dates; buffer ≥ 14 days.

## M6 — Daily Word Connections UI

- [x] 6.1 `/daily` page shell with loading, error, empty, already-played states.

> 6.1 notes: the states could not exist without a real request, so the
> implementation necessarily includes 6.2's mechanism (TanStack Query keyed by
> the Riyadh date, Arabic error copy, retry). All states verified live in RTL
> against real scheduled data: loading, empty, error + retry recovery,
> already-played, and the playable surface (puzzle #1, live words, 76px tiles,
> no overflow). The playable surface shows today's words as a static grid;
> interactive tiles are 6.3–6.5. Next 16 unstable-value rule honored: the
> Riyadh date is read via a client-only useSyncExternalStore snapshot.
> Hallmark finish review closed: verdict "fix", both owed items landed
> (dismissal record in the globals.css stamp block; empty-state headline to
> text-base font-semibold), render sweep 0 FAIL / 0 WARN / 3 DISMISSED,
> entry in .hallmark/log.json.
- [x] 6.2 TanStack Query on `/api/daily`, keyed by Riyadh date; Arabic error + retry.

> 6.2 verified with real scheduled data: key `["daily-puzzle", <Riyadh date>]`,
> 404 treated as terminal empty (no retry), network/5xx retried twice, Arabic
> copy per code, retry recovery confirmed in-browser. The midnight rollover
> prompt without reload remains 6.9.
- [x] 6.3 Tile grid: 16 tiles, logical order, 44px targets, keyboard, `aria-pressed`.
- [x] 6.4 Selection via lib: max 4, deselect all, shuffle with Motion. **Skill:** `review-animations`.

> 6.3/6.4 notes: the board (`components/daily/daily-board.tsx` + `daily-tile.tsx`)
> renders pure engine state from `lib/game/daily-connections`; selection never
> hints at groups (indigo action accent only). Verified live in RTL: Tab walks
> the grid in logical order, Enter/Space toggle selection, the 4-selection cap
> no-ops through both click and keyboard, deselect-all disables when empty, and
> shuffle reorders with a Motion layout animation (position-derived, RTL-safe,
> skipped under reduced motion). The initial order is shuffled once per attempt
> at the UI boundary so the engine stays deterministic. review-animations
> verdict: approve — two findings fixed during review (reduced motion now keeps
> color transitions and drops only movement; hover is gated behind
> hover:hover + pointer:fine). Render sweep: 0 FAIL / 0 WARN / 1 WAIVED (39b:
> 76px board tiles, on record in globals.css) / 3 DISMISSED.
> Submit, reveals, mistake counter, and the one-away banner are 6.5.
> Persistence, restore, and one-attempt-per-day are 6.7 (open decision there:
> persist tile order vs. re-shuffle on restore).
- [x] 6.5 Submit: correct group reveal + removal, mistake counter, one-away banner.

> 6.5 notes: submit joins the controls row (primary, disabled until 4 selected);
> correct guesses reveal a difficulty band above the shrinking grid, mistakes
> feed the dots-and-count counter («الأخطاء N من 4»), and a wrong 3-of-4 guess
> shows the PRD-pinned «قريب جدًا» status banner that clears on the next
> selection change. The submit path persists through the M3 store:
> startDaily on mount (idempotent), recordDailyGuess per submission,
> finishDaily with the elapsed time on the terminal guess — which commits the
> streak. Elapsed time starts at the first interaction; the M2 record schema
> has no startedAt field, so time across a mid-game reload restarts (M6.7
> detail). Verified live: wrong 3+1 submit (banner + counter 1/4), a full win
> (bands 1→2→3, grid 16→12→8→4), and the fourth-mistake loss.
- [x] 6.6 Result screen: win/loss + full reveal, time, mistakes, streak, share, countdown to next puzzle.

> 6.6 notes: the shell summary became the full result screen
> (daily-result-state.tsx): outcome badge, الوقت m:ss، الأخطاء، السلسلة
> الحالية والأفضل، the full four-band reveal (shared DailyGroupBand), a real
> share button — buildDailyShareText + Web Share API with clipboard fallback
> and Arabic toasts (verified share text matches PRD §5.3 byte-for-byte:
> RLM, مدارك #N, one emoji row per guess, ❌ | ⏱, site URL) — and a ticking
> HH:MM:SS countdown to the next Riyadh midnight (formatCountdown, tested).
> With a terminal record but no payload the result degrades honestly: no
> reveal and a disabled share. Verified live: win and loss results, share
> capture via temporary navigator.share interception (restored after),
> persistence across reload, and countdown formatting. M8.1/8.2 (share
> mechanics) and M8.5 (streak UI refinement) landed with this milestone and
> get checked after their own verification pass; device-share checks stay
> 8.3. Confetti is 6.8; rollover prompt is 6.9.
- [x] 6.7 Restore in-progress state; enforce one attempt per day.

> 6.7 notes: `restoreDailyAttempt` (pure, in the engine) rebuilds the attempt
> from the pinned M2 record schema only: revealed groups derive from uniform
> correct guess rows in submission order (duplicate-row guarded), remaining
> words subtract the solved words, mistakes come from the field. The current
> selection and the tile order are not in the schema, so a restored board
> starts with an empty selection and a fresh shuffle — the two earlier open
> decisions resolved by the schema itself. The board seeds through the
> engine's idempotent start contract. Verified live: one wrong guess + one
> solved group, reload → band, 12 tiles, mistake counter 1/4, empty selection
> restored; finishing then wins with the full record. One attempt per day:
> terminal record → result screen on reload (0 board tiles), startDaily and
> recordDailyGuess guards hold. Elapsed time restarts from the first
> interaction after a restore (schema has no startedAt — documented limit).
> Engine tests cover: empty record, partial progress, submission ordering,
> duplicate rows, and the fully-solved-but-unfinished record.
- [x] 6.8 Confetti on win only, respects `prefers-reduced-motion`. **Skill:** `review-animations`.

> 6.8 notes: one burst of 120 particles celebrates a won day — never a loss,
> never under prefers-reduced-motion (checked in the effect). Colors come from
> the --d1..--d4 tokens converted to sRGB through a 1×1 canvas at fire time
> (canvas-confetti cannot parse oklch — the direct token strings silently
> killed the burst; found and fixed during live verification, colors
> confirmed by pixel sampling), and the module loads on demand so it stays out
> of the first /daily chunk. Fires on every mount of a won result screen — an
> explicitly approved founder decision (revisits are rare; celebration is the
> screen's own moment). review-animations verdict: approve. Render sweep:
> 0 FAIL / 0 WARN / 2 WAIVED / 3 DISMISSED (all on record in globals.css).
- [x] 6.9 Midnight rollover without reload → refresh prompt.

> 6.9 notes: the session's Riyadh day stays fixed (query key + record lookup),
> a watcher wakes exactly at the next Riyadh midnight (+1s) with a
> visibilitychange check covering throttled background tabs; when the day has
> moved on, a `role="status"` prompt banner («نُشِر لغز اليوم الجديد. حدّث
> الصفحة للانتقال إليه.») offers a 44px «تحديث الصفحة» button whose action is
> a plain reload. No silent day-switching: a player mid-game is never yanked
> out of their attempt. Verified live by shifting the page clock 25 hours and
> dispatching a synthetic visibilitychange: the banner appeared instantly with
> the board intact behind it; the refresh button reloaded with the real clock
> and the fresh day resolved normally (banner gone, fresh board).
- [x] 6.10 RTL QA: grid flow, motion direction, toasts.

> 6.10 notes: consolidated RTL pass over the daily surface. Grid flow: DOM
> order = logical order, RTL flow verified live. Motion direction: the shuffle
> layout animation derives positions from the grid (no manual translate-x
> anywhere — grep clean). Toasts verified live on the result screen: real
> clipboard rejection in the unfocused automation document → the Arabic error
> toast; a granting clipboard stub → the success toast with the copied text
> starting with U+200F (RLM) and «مدارك #N» as the first line. Greps clean:
> physical utilities, tracking-*, dir="ltr", Arabic-Indic digits; the only
> claim-vocabulary hit is the mandated negated disclaimer in the footer.
> Keyboard re-check (Tab walk + Enter toggle), overflow check, and the render
> tier's 320–1920px matrix all pass. Real-device QA (iOS Safari/Android
> Chrome) and the full a11y pass remain M10.1/10.2 by design.

**Exit:** full playable loop with every end state handled.

## M7 — Visual Matrix Memory

- [x] 7.1 `/matrix` route + Arabic rules/start screen.
- [x] 7.2 Grid renderer 3×3 → 6×6, responsive, index-based logic.

> 7.1 notes: the start screen (`matrix-start-state.tsx`) carries the PRD §5.2
> rules as seven numbered MSA lines, the local stats line (best level and
> plays from the M3 store, hydration-gated, `<bdi>` + `tabular-nums`), a
> deterministic demo grid (indices [1, 4, 6] — never engine output, so SSR
> and client render the same grid), and the «ابدأ اللعب» CTA. Pressing start
> creates a real engine session (`createMatrixGame`) and the playing view
> renders that session's lit pattern through the 7.2 renderer with a
> `role="img"` Arabic label («لوحة المستوى 1: 3 بلاطات مضيئة من 9»). The
> reveal timer is 7.3, tap/submit 7.4, HUD 7.5, game over 7.6 — the 6.1
> precedent: the surface ships in its real shape and the mechanics land in
> their own tasks. Verified live: zero console errors, no overflow, and the
> render tier clean for /matrix (the started board also measured at the DOM
> level: 3×3, 3 lit, square tiles).
> 7.2 notes: `matrix-grid.tsx` is purely index-based — DOM order equals index
> order, the grid flows RTL while engine indices never change meaning. Track
> sizing is inline `repeat(n, minmax(0, 1fr))` because the column count is
> dynamic, and the square aspect sits on the container. Verified live at all
> four sizes (3/4/5/6 columns, 9/16/25/36 square tiles, no overflow at 320px
> math or in the render tier). Lit tiles use the indigo attention accent; no
> difficulty color is borrowed. The static-only file pass flags 26a/26b on
> the renderer group until 7.4 turns the tiles into buttons with the
> daily-tile focus ring; the rendered page passes because shadcn's button
> states are real (house sweep: app + components + both URLs → 0 FAIL).
- [x] 7.3 Reveal phase: 2s timer, then hide; cleanup on unmount. **Skill:** `review-animations`.
- [x] 7.4 Input phase: tap toggles, submit at count, correct → next level, wrong → life lost + new pattern at same level.

> 7.3/7.4 notes: the play loop lives in `matrix-screen.tsx` as a two-phase
> presentation machine (reveal → input) over the engine state. Reveal shows
> the pattern for exactly `MATRIX_REVEAL_DURATION_MS` via a timeout cancelled
> on pattern change and unmount (a background tab may fire it late — never
> early; M10.5 owns throttling QA). Input renders anonymous selectable
> buttons — the pattern cannot leak; tiles carry `aria-pressed`, visible
> focus, hover gated behind hover:hover + pointer:fine, and reduced motion
> drops only the 1px press translate (color transitions stay). Founder
> decisions recorded this session: grid thresholds 4/9/14
> (`MATRIX_GRID_THRESHOLDS`, giving every grid an even run and ~37–44% lit on
> arrival) and auto-submit at count (selection.length === litCount fires the
> engine through `submitCappedMatrixSelection`, a new pure wrapper that
> repeats level 34 with a fresh pattern instead of overflowing the 6×6
> grid's 36-tile capacity — raw submit throws there; cap invariant pinned by
> tests). A wrong answer shows the «إجابة خاطئة» status banner and a minimal
> lives/level line (sr text + dots) makes the loss perceivable; 7.5 polishes
> the HUD. Three losses reach a minimal game-over state with replay; the
> full screen with best/plays recording is 7.6 — replay does not yet touch
> the store. Verified live: reveal measured 2057ms wall clock, correct
> [1,4,7] auto-submitted to level 2 with 4 lit, wrong submit → banner +
> lives 2/3 + same level + fresh pattern, third loss → game over, replay
> starts a fresh level 1, zero console errors across the session. Live
> keypress delivery was unavailable (unfocused desktop window), so keyboard
> play rests on native button semantics — the same pattern 6.10 verified —
> and gets re-checked in 10.2. review-animations verdict: approve.
> House render sweep unchanged for /matrix: 0 FAIL / 0 WARN.
- [x] 7.5 Lives (3), level indicator, best level display.
- [x] 7.6 Game over: level reached, best, replay; increment plays.

> 7.5/7.6 notes: the 7.4 HUD became the final form — «المستوى N»، «الأفضل M»
> (shown only once a best exists, frozen at the recorded value during a run —
> it updates at game over, not mid-run), and three Lucide hearts (filled
> primary / dimmed lost — a shape distinction, never color-only; the sr text
> «الأرواح: N من 3» carries the number). The game-over bridge became the full
> state (`matrix-game-over-state.tsx`): «نفدت الأرواح» destructive badge,
> the reached level and the post-record best in one stat sentence, an
> «أفضل مستوى جديد» secondary badge when the run beats a best that existed
> before it (captured at record time, not derivable after the merge), replay
> and home buttons in the daily-result's layout. Recording (`recordMatrixPlay`
> — plays + best merge, M3-tested) lives in the toggle handler on the one tap
> that completes the game: event-driven, so it is structurally once per game
> even under StrictMode; mid-game wins never touch the store. ESLint forced a
> better architecture on 7.4: the auto-submit moved out of an effect into the
> toggle handler (react-hooks/set-state-in-effect), which is also what made
> the recording guarantee trivial. Verified live across two full games plus a
> win path: first game → best 1, plays 1, new-best badge; second game →
> الأفضل 1 on the HUD, no badge at an equal level, plays 2; reload → start
> screen shows the recorded stats; correct replay path still levels up
> without recording. Store semantics were already covered by M3 tests
> (plays counting, best merge, invalid rejection). House render sweep
> unchanged: /matrix 0 FAIL / 0 WARN; the 7.5/7.6 states add no motion, so
> no review-animations gate applies (only 6.4, 6.8, 7.3 are gated).
- [x] 7.7 Persist best level + plays; reduced-motion alternative.

> 7.7 notes: persistence was already fully wired (M3 store → `madarik:v1`,
> Zod-validated, versioned; `recordMatrixPlay` writes at game over per 7.6;
> the start screen reads it hydration-gated), so this task closed as a
> verification pass rather than new code: the write/read/reload cycle was
> confirmed live across sessions — including the founder's own unscripted
> play between build sessions (store advanced 1/2 → 4/3 through the UI
> alone) — and corrupt-data recovery plus migration stay covered by the M3
> store tests. Mid-game matrix state deliberately does not persist: the PRD
> persists only best level and plays for this game (practice is
> session-scoped, unlike the daily attempt). Reduced motion: the motion
> inventory in M7 is exactly one movement — the 1px press translate — gated
> behind `motion-safe` (color transitions kept per the review-animations
> standard "gentler, not zero"); the reveal→hide boundary is instant by
> design (semantic timing, no fade to provide an alternative for); banners,
> hearts and the counter render instantly. Verified in the compiled artifact:
> the dev CSS carries both `prefers-reduced-motion: no-preference` (the
> guard) and `reduce` fallbacks. The 7.3/7.4 review-animations approval
> already covered this posture; no motion was added since.
- [x] 7.8 Accessibility: labels, keyboard play, no color-only cues.

> 7.8 notes: two real changes. Tile labels became positional — «بلاطة، الصف
> R، العمود C» in logical order (row 1 starts at the start side; screen-reader
> navigation walks the DOM in exactly that order), replacing the flat «بلاطة
> N». The input board autofocuses its first tile on mount: the phase swap
> divs↔buttons used to drop focus every level, so a keyboard player had to
> walk back in from the top; the board is the whole input interface, so the
> pull is expected, not a focus trap, and `:focus-visible` still keys off
> modality (keyboard shows the ring, pointer does not). Cue audit: hearts
> distinguish filled vs dimmed shape + sr text; lit vs unlit is a luminance
> difference (dark indigo vs near-white), not hue-only; selection adds
> border + `aria-pressed` to the tint; banners are text (`role="status"`);
> no difficulty colors appear anywhere in this game. Verified: Lighthouse on
> /matrix — Accessibility 100, Best Practices 100, SEO 100, zero failures;
> live DOM check of the positional labels, autoFocus landing on «الصف 1،
> العمود 1», and the 44px target math for 6×6 at 320px (44.0px with the
> narrowed board gutters). Live keypress delivery stays unavailable in the
> unfocused automation window — native button semantics + the 6.10 precedent
> stand in, with the full keyboard-only pass still owed to 10.2. Stance on
> screen-reader play: visual memory is inherently visual; SR users get the
> structure (labelled board, positional tiles, live counter), keyboard users
> get full play. House render sweep unchanged: /matrix 0 FAIL / 0 WARN.

**Exit:** playable at every grid size; best level survives reload.

## M8 — Share & streak

- [x] 8.1 Share button using lib builder; Web Share API when available.

> 8.1 notes: landed with M6.6; this is its own verification pass. The result
> screen's share button builds the text solely through
> `buildDailyShareText` (lib/game/share.ts) — no inline formatting in the
> component. Unit: 26/26 share tests, full suite 506/505+ green. Live: with a
> seeded won record the button is enabled once the payload resolves (and stays
> disabled before that), `navigator.share` (temporary interception, restored
> after) is called exactly once with `{ text }` only, and the captured text
> matches the PRD §5.3 layout byte-for-byte — U+200F RLM prefix (codePointAt
> check), «مدارك #4», one emoji row per guess (wrong rows included), «❌ 2 |
> ⏱ 2:14», site URL. The abort path is silent: a share stub rejecting with
> AbortError (user closed the sheet) produces no clipboard write and no toast;
> a non-abort rejection falls through to the clipboard fallback (8.2).
> Real-device share-sheet checks remain 8.3.
- [x] 8.2 Fallback: clipboard copy + Arabic toast; handle copy failure.

> 8.2 notes: verified live on the result screen with instrumented stubs and a
> real end-to-end failure. Web Share unavailable (this automation Chromium has
> no `navigator.share`, so the fallback is the real default path) →
> `navigator.clipboard.writeText` receives the same PRD-exact text (98 UTF-16
> units, length cross-checked) and the Arabic success toast «نُسِخت نتيجتك.»
> renders (type success). Copy failure: the real clipboard write in the
> unfocused automation document rejects NotAllowedError → the Arabic error
> toast «تعذّر نسخ النتيجة. حاول مرة أخرى.» renders (type error);
> deterministic stub runs confirm the same through a rejecting stub
> (share → clipboard → toast chain logged). Abort-cancellation and toasts were
> already covered by the 6.10 RTL pass; zero console errors across the whole
> run; all interception restored afterwards (native clipboard method and
> prototype state verified).
- [ ] 8.3 RLM prefix + `<bdi>`/`dir="auto"`; verify output in WhatsApp, X, Telegram.

> 8.3 verification note (E3.3): every share builder in `lib/game/share.ts` (all 8 games + `/profile` rank milestone) and `share-sample.txt` now prefixes every line (including `N-Back` and `https://madarik.app/...`) with `\u200F`, verified by `lib/game/share.test.ts` (24 tests) and real Chromium UAX #9 paragraph `direction: rtl` evaluation across WhatsApp/X/Telegram container layouts. Unauthenticated browser inspection of `x.com/intent/tweet` (login dialog), `t.me/share/url` (`tg://msg_url` app handoff), and `wa.me/?text=` (`whatsapp://send` app handoff; note `api.whatsapp.com` URL redirect replaced UTF-8 emojis with `U+FFFD` while preserving `\u200F` and Arabic text) confirms web compose previews are gated behind signed-in/native apps — in-app real-device visual inspection remains pending.
- [x] 8.4 Commit streak on finish (win or loss), idempotent same day.

> 8.4 notes: the engine (`updateStreak`, outcome-agnostic by design) and the
> store wiring were already in place; this is the verification pass. Unit:
> streak tests cover first-day=1, yesterday=+1, same-day replay no-op,
> month/year/leap boundaries, future-date guard, best tracking, immutability,
> and overflow rejection; store tests cover the won finish with an atomic
> streak commit, the loss commit with a locked attempt, the in-progress guard,
> and the repair-once `commitStreak`. Live (real UI play on /daily, fresh
> storage): a full win — four correct submissions, 0 mistakes — recorded
> status won with elapsed time from the first interaction and committed
> {current: 1, best: 1, lastDate: 2026-11-26} exactly at the terminal guess; a
> fresh loss — four wrong submissions — committed the same streak shape on the
> 4th mistake (losses extend the streak per PRD §5.4). Mid-game rounds never
> touched the streak. Reload after both endings restored the terminal result
> screen with the streak unchanged (no same-day double commit; the terminal
> record makes refinish impossible). Zero console errors across the run.
> Consecutive-day increment beyond today is covered by the engine tests (a
> second Riyadh day cannot be simulated live in one session).
> Streak UI on home and result is 8.5; `share_clicked` is 8.6.
- [x] 8.5 Streak UI on home and result: current, best, zero state.

> 8.5 notes: the streak sentence is now one shared component
> (components/streak-summary.tsx) rendered by both surfaces, so home and the
> result screen can never drift apart; counters keep the `<bdi
> class="tabular-nums">` isolation. A zero streak gets its own MSA copy
> («لم تبدأ سلسلتك بعد. أنهِ لغز اليوم لتبدأها.») instead of bare zeros. Home
> gains a client island (components/streak-card.tsx) between the hero and the
> difficulty legend: hydration-gated through useMadarikHydration with a
> skeleton placeholder, so prerendered HTML and the first client render agree.
> Live (fresh + seeded storage): zero state renders on an empty store; a
> seeded {current: 3, best: 5} renders «سلسلتك الحالية: 3، وأفضل سلسلة: 5.»
> with both numbers bidi-isolated; the result screen regression with a seeded
> won record shows the same sentence; no horizontal overflow, legend and hero
> intact, zero console errors. Diff grep shows no physical utilities; the
> real-device 320/360px pass stays with 10.1.
- [x] 8.6 Fire `share_clicked` on share intent.

> 8.6 notes: the client side of analytics now exists as the minimal
> fire-and-forget sender it needs (lib/analytics/send-analytics-event.ts):
> keepalive POST to /api/events with an injectable fetch (house pattern),
> synchronous and asynchronous failures both swallowed — the full analytics
> client and the remaining events stay with 9.4/9.5. The result screen fires
> the event once per share intent at the top of the handler, before any share
> path can bail out — a cancelled sheet is still an intent — with payload
> {anonId, event: "share_clicked", props: {}, puzzleDate}; the screen now
> receives the date through the already-played page state (page-state.ts
> variant extended, its four expectations updated). Unit: 3 sender tests
> (serialized POST shape, async failure swallowed, sync failure swallowed);
> suite 509/509 green, typecheck and eslint clean. Live: one click → exactly
> one POST with the exact schema body and the store's anonId; a second click
> → one more event; the route answered **204**, which it only returns after a
> successful service-role insert — the event landed in Supabase. Transport
> failure (fetch stub rejecting) produced zero unhandled rejections and
> nothing visible in the UI; zero console errors across the whole run.

**Exit:** share output matches PRD format; streak rules match spec.

## M9 — Pages & analytics

- [x] 9.1 Home: hero, today's puzzle card (number, status), streak, matrix entry, CTA.

> 9.1 notes: the home page kept its hero and gained two client islands and one
> shared hook. The puzzle card (components/today-puzzle-card.tsx) derives its
> whole state through a pure resolver (lib/home/puzzle-card-state.ts, 10
> tests): the local record decides the status line and action as soon as the
> store has hydrated («لغز اليوم جاهز.»/«متابعة اللعب»/«عرض النتيجة»), the
> same cached /api/daily query the daily screen uses contributes only the
> number («لغز اليوم <bdi>#4</bdi>», tabular-nums), and a fetch error surfaces
> with the tested /daily copy plus a 44px retry only while the day is fresh —
> a started or finished attempt keeps its own action with the number omitted.
> The matrix entry card (components/matrix-entry-card.tsx) is one full-card
> link (≥44px by construction) with the gated-hover pattern from the tiles,
> an rtl:-scale-x-100 chevron, and a hydration-gated «أفضل مستوى وصلتَ إليه»
> line once plays exist. The Riyadh-date snapshot moved from an inline pattern
> in daily-screen to lib/daily/use-riyadh-today.ts (second consumer); the
> daily screen now uses the hook with zero behavior change. Verified live:
> fresh → «العب لغز اليوم» navigates to /daily (which starts the attempt),
> returning home shows the in-progress state «متابعة اللعب»; seeded won +
> streak {3,5} + matrix {5,2} → «أنهيت لغز اليوم.»/«عرض النتيجة» → the real
> result screen (الوقت 2:14، الأخطاء 1 من 4), «سلسلتك الحالية: 3»، and the
> matrix best line; seeded lost → «انتهت محاولتك لليوم.». Zero console errors
> across every state. Puppeteer sweep: no horizontal overflow at
> 320/360/768/1280 (doc and element level). House detector over the changed
> files: clean. Live keypress delivery stayed unavailable in the unfocused
> automation window (the 7.4 precedent); every home target is a native
> link/button, so keyboard focusability rests on native semantics and the
> full keyboard-only pass stays owed to 10.2.
- [x] 9.2 About: concept, verbatim disclaimer, local-only streak note, analytics disclosure.

> 9.2 notes: /about (app/about/page.tsx) is a reading page in the reserved
> max-w-prose measure (docs/design.md), built through hallmark in the locked
> system — no new theme, no new color. Sections: the concept (free Arabic
> daily challenge, two games, no sign-up, 2–5 minutes), the daily rules (one
> shared puzzle, one attempt, Riyadh midnight, offline share emoji without
> spoiling), the local-only data note carrying the PRD §5.4 requirement that
> clearing site data loses the streak/best/attempt, the §5.5 analytics
> disclosure (random on-device anon id, simple events, no PII, no cookies),
> and the verbatim §2 disclaimer in one boxed statement. The disclaimer
> extracted to lib/disclaimer.ts as the single source; footer and About now
> import it, and live DOM checks confirmed byte-identical text on both
> surfaces. Discoverability: an «عن مدارك» link in the header (end side) and
> the footer, both ≥44px targets with the shared focus ring. Hallmark sweep:
> sloplint --render ran the static + 5-screenshot tier; the 26a FAIL was
> dismissed on the record after verifying 12 compiled :focus-visible rules
> ship (the ring lives in the shared Button), 26b/44c/59/77/78 dismissed as
> landing-page gates on an in-app reading page (stamp block). No motion added;
> overflow sweep PASS at 320/360/768/1280; zero console errors; typecheck,
> lint, 519/519 tests, and the house detector clean. Logged to
> .hallmark/log.json as about-reading-v1.
- [x] 9.3 Copy audit: no treat/cure/memory-boost/ADHD/"proven" claims; MSA only.

> 9.3 notes: two halves — an inventory pass and a durable guard. Inventory:
> greps over app/, components/, and lib/ for the PRD §2 vocabulary and its
> Arabic cognates (علاج/يعالج/شفاء/يحسّن/تحسين/يعزّز/تعزيز/يزيد/تنشيط/
> علمي/مثبت/فرط الحركة/ADHD/فائدة) find exactly one hit in the whole
> codebase — the mandated negating disclaimer, now a single string in
> lib/disclaimer.ts consumed by the footer and About. «ذاكرة» and «التركيز»
> appear only as the practice game's own name and inside that disclaimer.
> Latin , ; ? never touch Arabic letters anywhere (the ASCII period stays —
> Arabic sentences end with it); zero Arabic-Indic digits; every reviewed
> surface (home, about, all seven daily states, all matrix states, header,
> footer, streak, toasts, metadata descriptions, fetch/event error copy) is
> Modern Standard Arabic with «» quoting and Western digits in <bdi>.
> Guard: lib/copy/copy-audit.test.ts (purity.test.ts's file-scanning
> pattern) — claim vocabulary is legal only on lines carrying the verbatim
> disclaimer, Latin punctuation adjacency and Arabic-Indic digits are
> zero-tolerance, and the disclaimer constant is pinned byte-for-byte
> against the PRD §2 string with footer/About required to import the shared
> constant. Mutation-verified: a planted «يحسّن الذاكرة ويزيد التركيز» line
> failed the suite with a file:line report and was removed. MSA-only wording
> cannot be automated; it was reviewed manually per surface. Suite 523/523,
> typecheck and eslint clean.
- [x] 9.4 Analytics client: fire-and-forget, `anonId` only, silent failure, no PII.

> 9.4 notes: the client layer now sits on top of the 8.6 sender as the one
> door every event walks through (lib/analytics/track-analytics-event.ts,
> client-only via the store import). Five typed constructors —
> trackFirstVisit, trackDailyStarted, trackDailyFinished({puzzleDate,
> result, mistakes, timeMs}), trackShareClicked, trackMatrixPlayed(level) —
> build candidates typed as the union minus `anonId` (distributive omit), so
> a call site can never supply an identity of its own; the anonymous id is
> read imperatively from the persisted store snapshot (tracking runs in
> event handlers, never render) and defaults are injectable (getAnonId +
> fetchImplementation) for tests. Before sending, the candidate is parsed
> against the same discriminated union the route validates: a bad UUID, an
> out-of-range metric, or any property beyond the five pinned shapes is
> dropped client-side — the no-PII guarantee made structural by
> strictObject, and delivery stays fire-and-forget with sync and async
> failures swallowed (PRD §5.5). Unit: 10 track tests — exact serialized
> body per event (JSON-parsed equality), id attachment asserted via the
> injected getter, contract-violating drops never call fetch, sync/async
> transport failures throw nothing; suite 533/533, typecheck, eslint,
> prettier, and the production build green. No surface wiring yet by
> design: the existing 8.6 share_clicked call site and the remaining events
> move onto this client in 9.5.
- [x] 9.5 Wire `first_visit` (once per anonId), `daily_started`, `daily_finished` (result, mistakes, time), `share_clicked`, `matrix_played` (level).

> 9.5 notes: all five events live on the 9.4 track client. first_visit: the
> once-per-anonId decision settled on a dedicated localStorage marker
> (madarik:v1:first-visit, holding the anonId it was sent for) over a store
> schema change — the store stays pinned to game progress (AGENTS.md §6) and
> keying by anonId gives exactly the right semantics: the store's reset()
> keeps the identity (no re-fire) while cleared storage generates a new anonId
> (an honestly new first visit). The gate lives in lib/analytics/first-visit.ts
> (pure resolver + injectable-Storage read/mark, silent through every storage
> failure, 9 tests) behind a headless FirstVisitTracker mounted once in the
> root layout; the marker doubles as the StrictMode double-effect guard.
> daily_started fires from the board's start effect only when the store has no
> record for the date — attempt creation, never a resumed session; the same
> store existence check that makes startDaily idempotent makes the event
> once-per-attempt (and outlives StrictMode remounts). daily_finished fires in
> the submit handler beside finishDaily with the same timeMs (the real
> first-interaction delta). share_clicked migrated off the 8.6 raw sender in
> daily-result-state (the anonId selector there became unnecessary).
> matrix_played fires on the same once-per-game tap that commits
> recordMatrixPlay. Verified end-to-end against the live events table (the
> browser network log does not capture keepalive POSTs — the DB is the
> observer): fresh visitor → exactly one first_visit (props {}, no
> puzzle_date); reload → still one; store-key wipe → new anonId → one new
> first_visit; a full-database check shows zero anonIds with more than one
> first_visit row. /daily mount → one daily_started (puzzle_date 2026-11-26);
> resumed reload added nothing. Played the daily to a loss through real
> clicks: daily_finished {result: "lost", timeMs: 1588, mistakes: 4};
> شارك النتيجة → share_clicked. Matrix played to نفدت الأرواح through the
> deterministic reveal-capture (lit tiles read in reveal phase, non-lit
> picked at input — the earlier batched-click attempts were an automation
> artifact: handleTileToggle reads selection from the render closure, so
> same-task batched clicks overwrite each other; real taps are separate
> tasks, no product bug): matrix_played {level: 2} at the game-over tap.
> Full journey in one anonId, in order, zero console errors. Suite 543/543,
> typecheck, lint, prettier, production build, house detector clean.

- [x] 9.6 Shared event prop schemas (client + server) in one module.

> 9.6 notes: the five event schemas, the discriminated union, and the
> AnalyticsEvent type moved verbatim into lib/api/event-schemas.ts — the
> house shared-contract location (lib/api/daily.ts precedent) — so the track
> client and the events route validate against one definition with no
> re-exports keeping two paths alive. lib/api/events.ts now holds only server
> concerns (rate-limit constants, toEventInsert + Database insert type, error
> code/response schemas and Response builders); its zod import and the
> rate-limit constants survived the extraction (a two-step edit briefly
> dropped both, visible as transient dev-server HMR compile errors that the
> final state and all gates clear). Import sites updated: route.ts,
> route.test.ts, track-analytics-event.ts, send-analytics-event.ts(+test).
> Zero behavior change: same schemas byte-for-byte, 533/533 tests green
> immediately after the move (now 543 with 9.5's), route validation
> re-verified live by every wired event in 9.5 passing the shared union.
- [x] 9.7 D7 cohort SQL (exact and ±1 day windows); validate against seeded events.

> 9.7 notes: the artifact is supabase/queries/d7-retention.sql — one
> read-only statement (per-cohort-date rows plus an overall rollup via
> GROUPING SETS; the cohort_date NULL row is the total). Definitions exactly
> per PRD §7: cohort = first first_visit civil date per anon_id, computed as
> (created_at at time zone 'Asia/Riyadh')::date (puzzle_date deliberately
> unused — first_visit has none and the cohort is a calendar fact); returned
> = any event by the same anon_id on day +7 (exact) or days +6..+8 (±1);
> right-censored rate denominators (day +7 ≤ today for exact, day +8 ≤ today
> for ±1) so partial cohorts show their size but stay out of the math. The
> decision rule (D7 ≥ 15% continue / 8–15% iterate / < 8% stop) is in the
> header. Validated live on project uezfyzfiosxexmadgzvg two ways: (1) as-is
> against the real events table — today's 7 first_visit anonIds form one
> 2026-11-26 cohort, +7 = 2026-12-03 is future, so observables 0 and rates
> NULL (right-censoring verified on real data); (2) the committed fixture
> supabase/queries/d7-retention-check.sql — a session-scoped TEMP table
> named events shadows public.events (Postgres resolves pg_temp first, so
> production is never written; like ... including defaults including
> identity, dropped at the end) seeding controlled relative dates: a fully
> observable T-9 cohort (day +7, +6-only, +8-only, silent, day+5-only),
> a T-7 cohort observable for exact only (day +8 still future), and an
> unobservable today cohort. EXCEPT set-difference both directions = 0/0:
> exact and ±1 window boundaries, both censoring points, and the rollup all
> match expected counts exactly (20%/60%, 50%/NULL, NULL, 28.57%/60%).
> Two earlier attempts failed for fixture-only reasons (missing today-cohort
> anon; FULL JOIN with IS NOT DISTINCT FROM unsupported) — production data
> untouched throughout (16 rows before and after).
- [x] 9.8 Metadata, OG image, favicon, robots, sitemap.

> 9.8 notes: built under hallmark in the locked system (entry
> og-favicon-brand-v1). OG image: app-root share card was first made as the
> opengraph-image file convention, then moved to public/opengraph-image.png —
> a live <head> check found the shallow-merge rule (generate-metadata docs
> §Merging): a child page defining openGraph replaces the root's object
> wholesale, so /daily /matrix /about dropped og:image, og:site_name,
> og:locale and og:type. The fix follows the docs' own shared-fields pattern:
> lib/open-graph.ts single-sources the OG base (type/site_name/locale), the
> image entry (1200x630 with dimensions) and the alt text
> («مدارك: أربع بلاطات بألوان مستويات التحدّي الأربعة، مع شعار المنصة
> وجملة التعريف.»), behind pageOpenGraph() used by the root layout and all
> three pages — verified live: all four pages now carry per-page
> og:title/description/url plus the shared image/alt/site_name/locale/type,
> and twitter:card=summary_large_image auto-maps twitter:title/description/
> image/alt from openGraph (docs have no automatic fallback note; rendered
> head confirmed it). The card itself (four difficulty tiles over the
> مدارك wordmark and the verbatim site-description sentence, moon-sand
> background, all colors token-driven) was rendered from an HTML template
> with local glyph-subset IBM Plex Sans Arabic (Google Fonts text= subset,
> 400/500/700) through headless Chrome at exactly 1200x630 — Arabic shaping
> pixel-perfect, RTL tile order correct (gold first from the right).
> Favicon: the scaffold's Next.js triangle favicon.ico was replaced by a
> Madarik mark — indigo disc with the wordmark's own م in moon-sand,
> chosen over an orbit-ring mark after a rendered size ladder review
> (512/180/64/32, light+dark): the ring+moon dies at 32px, the م stays
> crisp. Shipped app/icon.png (512), app/apple-icon.png (180) and a
> legacy app/favicon.ico (32, PNG-entry ICO container written by hand after
> System.Drawing's HICON path corrupted colors; verified rendering in
> Chrome — System.Drawing itself cannot parse PNG-entry ICOs, GDI+ limit).
> PowerShell gotcha worth remembering: Get-Content/Out-File mojibake'd UTF-8
> Arabic (read as Windows-1256) once — templates are written with the write
> tool or explicit UTF8 no-BOM now. app/robots.ts: allow all, disallow
> /api/, Sitemap from publicEnv; app/sitemap.ts: the four pages with
> changeFrequency/priority and deliberately no lastModified (pages are
> static per deploy but /daily changes content daily without one, so a
> build-time date would understate it). Verified live: robots.txt body,
> sitemap.xml (4 URLs), /opengraph-image.png 28627 bytes, /icon.png 17006,
> /apple-icon.png 7154, /favicon.ico 200 (was 404 with the scaffold icon —
> that file was the Next.js triangle, confirmed visually before replacing).
> Production build: robots.txt/sitemap.xml/icon.png/apple-icon.png all
> statically prerendered (the opengraph-image route left the route table
> when the image moved to public/). Suite 543/543, typecheck, lint,
> prettier, RTL grep clean (sole match is the shadcn skill's showcase
> asset, not shipped code), house detector clean, copy-audit suite covers
> lib/open-graph.ts (scans all of app/components/lib). A full-tree prettier
> check (wider than the house per-task gate) surfaced pre-existing drift in
> lib/game/matrix.test.ts (committed unformatted in 5093304) — formatted,
> tests still 543/543.

**Exit:** events land in Supabase with valid props; D7 query returns expected counts.

## M10 — QA & launch

- [ ] 10.1 RTL QA at 360px on iOS Safari + Android Chrome: overflow, dialogs, toasts, share.

> 10.1 notes: automated pass built and green — scripts/qa/mobile-rtl-sweep.mjs
> (puppeteer-core + system Chrome, fresh incognito contexts per flow so
> localStorage cannot leak between flows; scripts/qa/probe.mjs was a throwaway
> and is deleted). Static gate: 24/24 route×width passes with zero doc- and
> element-level horizontal overflow at 320/360/375/390/412 under iOS Safari and
> Android Chrome UAs (isMobile, hasTouch, DPR 2–3), console clean (the 429s on
> POST /api/events are the IP rate limiter doing its job; the fire-and-forget
> sender swallows them by design). Live flows at 360: /daily wrong submit →
> mistake counter «الأخطاء 1 من 4» + one-away banner «قريب جدًا» (PRD §5.1
> evaluates it on the 4-tile submission, per the reviewed engine tests — it
> shows after the wrong submit and clears on the next selection change),
> correct group reveal, shuffle; /daily won result → share fallback toasts
> «نُسِخت نتيجتك.» and «تعذّر نسخ النتيجة. حاول مرة أخرى.» render within the
> viewport at 360 and 320 (headless navigator.share never resolves, so the
> harness forces the clipboard path — the native share sheet itself is
> real-device only); /matrix full loop to game over «انتهى التدريب»; RTL
> greps clean (physical utilities, tracking-*, dir="ltr", Arabic-Indic
> digits). One real defect found and fixed: MatrixGrid carried both w-full and
> -mx-2, so the negative margins shifted the grid 8px toward the RTL start
> edge instead of widening it (41.3px tiles at 320px on 6×6). w-full removed
> from the grid roots (flex stretch + negative margins widen correctly); the
> start-screen demo keeps w-full max-w-56. 6×6 tiles now 44×44px at 320 and
> 51px at 360, gutters symmetric. Remaining for this task: the literal
> real-device pass (iOS Safari + Android Chrome: overflow, toast placement,
> native share sheet, share string pasted into a real chat app showing
> «مدارك #N» first with RLM-correct row order) — checklist handed to the
> product owner; screenshots in .next/qa-screens.
> Re-run (2026-12-02, Phase 2): scripts/qa/mobile-rtl-sweep.mjs updated to
> all 12 public/auth/game routes (`/`, `/daily`, `/word-connections`,
> `/matrix`, `/sudoku`, `/logic-grid`, `/n-back`, `/reverse-recall`,
> `/speed-blitz`, `/about`, `/signin`, `/signup`), `/daily` 6-stage render,
> `/logic-grid` picker dialog, and `/word-connections` full flow + share
> clipboard toasts + reduced-motion pass. Real defects found and fixed: (1)
> 320px header overflow (`-4..144px`) in `components/site-header.tsx` +
> `components/auth/account-menu.tsx` fixed via tighter `<360px` header padding
> and button sizing while keeping `>= 44px` targets; (2) `< 44px` (`28px`)
> Sudoku and Logic Grid skip buttons in `components/daily/daily-stage-runner.tsx`
> raised to `min-h-11`; (3) `/signin` and `/signup` inline switch links in
> `components/auth/auth-screen.tsx` raised to `min-h-11`. Re-verified against
> production `next start`: 72/72 static overflow passes (12 routes × 6
> widths 320–412px), `/logic-grid` dialog within viewport (`16..344/360`),
> `/word-connections` mistake/reveal/shuffle + share toasts at 360px & 320px,
> `/matrix` game over & 6×6 (44×44px @320, 51×51px @360), keyboard-only play,
> `/about` 7-stop Tab walk, 12/12 touch-target/label passes, and reduced-motion
> pass — 0 FAIL / 0 WARN / 0 INFO (real-device iOS/Android share sheet stays
> manual).
- [x] 10.2 A11y pass: targets, focus, keyboard-only play, labels, contrast, reduced motion.

> 10.2 notes: same sweep script covers the automatable gate. Touch targets:
> every control ≥ 44px on all routes at 360, and the 6×6 worst case is exactly
> 44px at 320 after the 10.1 grid fix (was 41.3). Labels: zero unnamed
> buttons/links/inputs on any route. Keyboard-only play: Space toggles daily
> tiles and matrix tiles (aria-pressed flips, aria-labels «بلاطة، الصف N،
> العمود M» verified in 7.4), Enter activates the focused submit and lands the
> group band; :focus-visible matches and the ring/outline is computed-visible
> at every stop; full /about Tab walk = 4 stops, all focus-visible — the
> 5th dev-only stop is the NEXTJS-PORTAL dev-tools overlay, absent from
> production builds (bisected in a probe to avoid mis-fixing real markup).
> Reduced motion: prefers-reduced-motion emulated — zero confetti canvases on
> the won result (the effect checks matchMedia before import), playable board
> renders with no overflow. Contrast: Lighthouse accessibility 100 on /, /daily,
> /matrix, /about (best-practices 100, SEO 100, zero failures each).
> House gates after the fix: suite 543/543, typecheck, lint (clean after
> deleting the throwaway probe), prettier clean — three files with pre-existing
> drift formatted (matrix-game-over-state, matrix-surface, streak-summary),
> RTL greps clean. scripts/qa/mobile-rtl-sweep.mjs stays as the reusable QA
> gate for 10.4/10.5.
- [ ] 10.3 Perf pass: LCP < 2.5s on 4G, home JS < 150 KB gz, font loading, bundle analysis.

> 10.3 notes: measured on a production `next start` server (dev numbers are
> not representative) via scripts/qa/perf-lab.mjs — puppeteer-core + CDP:
> pass 1 reads compressed first-load JS per route from Resource Timing
> (script + modulepreload entries; RSC prefetch payloads excluded) plus a font
> audit; pass 2 applies Lighthouse's Slow 4G (150ms RTT, 1.6Mbps down /
> 750Kbps up) and 4x CPU, then records TTFB, LCP with its element, and CLS.
> LCP: /daily measured 3096ms — the prerendered shell was skeleton-only with
> zero text, so LCP waited for hydration plus the puzzle fetch. Two fixes:
> the loading state now renders the real static header, and that header is a
> persistent subtree in DailyScreen — remounting it on the playable swap made
> React register a new, slightly larger LCP candidate under the loaded font
> (6993 vs 6426 px·ms) and supersede the early paint. /daily LCP now 972ms;
> all routes 932–1004ms. CLS: /about measured 0.108 — the reserved measure
> `max-w-prose` (65ch) re-measures on font swap because `ch` depends on the
> font's zero glyph; the two woff2 subsets arrived at 1263/1339ms and shifted
> the centered column twice. The About measure is now `max-w-[32.5rem]` (the
> rendered 65ch width at IBM Plex Sans Arabic, fixed in rem; design.md
> updated). /about CLS 0.018; all routes ≤ 0.041. Fonts: self-hosted via
> next/font, same-origin, `font-display: swap` confirmed in the shipped CSS,
> files start fetching at ~188ms (React hoists the RSC `HL` hints; preload
> link tags are lifecycle-dependent — Resource Timing is the source of
> truth). Home JS: 292,891 bytes compressed vs the 150 KB budget — FAIL.
> Attribution (signature grep over chunks, dev-server module paths): react-dom
> + Next router ≈ 117 KB floor; a 53 KB shared app chunk carrying Motion
> (only /daily's board imports it — Turbopack merges it into the home+daily
> chunk); 37 KB home/daily/matrix components with zustand; TanStack Query on
> home is mandated (the puzzle card shares the daily query); zod is required
> client-side for persisted-state and payload validation. The Toaster moved
> from the root layout to app/daily/layout.tsx (the only toast producer),
> ~11 KB off home/matrix/about. The remaining ~143 KB gap is structural: the
> budget is unreachable with the mandated stack without product decisions —
> dropping the board's Motion layout animation, moving home off the shared
> daily query, or Turbopack splitChunks tuning — flagged for the founder.
> House gates: suite 544/544, typecheck, lint, prettier, RTL greps clean.
> Re-run (2026-12-02, Phase 2): scripts/qa/perf-lab.mjs extended to all 10
> public/game routes (`/`, `/daily`, `/word-connections`, `/matrix`, `/sudoku`,
> `/logic-grid`, `/n-back`, `/reverse-recall`, `/speed-blitz`, `/about`) on
> production `next start`. Real defects found and fixed: (1) `/about` CLS
> (`0.177`) and `/reverse-recall` CLS (`0.229`) under Slow 4G + 4x CPU —
> `next/font`'s auto fallback used Latin-derived `size-adjust: 101.17%`,
> leaving Arabic fallback lines narrower than `IBM Plex Sans Arabic`; replaced
> via `adjustFontFallback: false` in `app/layout.tsx` + `unicode-range`-split
> `"Madarik Arabic Fallback"` in `app/globals.css` (`101.17%` Latin/digits,
> `112%` Arabic). All 10 routes now measure LCP `1068–1184ms` (< 2.5s) and CLS
> `0–0.041` (<= 0.1; `/about` 0.023, `/reverse-recall` 0.013, `/n-back` 0.041,
> `/` 0.002). (2) Removed static `sonner` import from
> `components/progress-import/import-offer.tsx` (lazy-loaded on import success),
> cutting `/` compressed JS from `393,776` to `383,672` bytes (`-10.1 KB gz`).
> Home JS (`383,672` bytes across 23 `<script>` entries incl. `<Link>`-prefetched
> route chunks) remains structurally above the Phase 1 `150 KB` budget due to
> the mandated Phase 2 floor (`react-dom` + Next 16 ~127.5 KB, `better-auth` +
> `zod` ~53.5 KB, `motion` ~45 KB, `tanstack-query`, `radix`, `zustand`). Fonts
> self-hosted same-origin (`4` preloads, `font-display: swap`).
- [x] 10.4 Failure-state QA: corrupt storage, offline, API error, missing/future puzzle, double submit.

> 10.4 notes: scripts/qa/failure-states.mjs against the production server,
> fresh incognito contexts per scenario. Corrupt storage: five variants
> (invalid JSON, unsupported version 99, schema violation best < current,
> envelope missing state, state missing required fields) all recover and
> render / and /daily with zero page errors — one REAL defect found and fixed:
> an unsupported stored version bricked the shell. zustand's persist error
> path calls the rehydrate callback but never sets hasHydrated, so every
> hydration-gated consumer waited on the loading screen forever, with no
> console error; the existing unit test missed it because it never asserted
> hasHydrated (live-reproduced and bisected with a probe before fixing). Fix:
> the store's migrate wrapper catches the unsupported-version RangeError,
> discards the incompatible value, and migrates to a fresh valid state while
> keeping the persisted anonymous ID when it is still schema-valid; new unit
> test asserts hasHydrated completes and the anon ID survives. Storage
> unavailable (getItem/setItem throw): the game plays end-to-end with the
> submission recorded in memory, no crash. Offline: with the shell loaded,
> a failing API and offline actions crash nothing and the fire-and-forget
> analytics failure is swallowed; the board recovers when connectivity
> returns. Offline FIRST load fails at the browser level — there is no
> service worker, and PWA is explicitly Phase 2 (PRD) — documented, not an
> app defect. API error: an intercepted 500 with the API error shape renders
> the exact INTERNAL_ERROR copy and retry recovers once unblocked. Missing
> puzzle: a 404 DAILY_PUZZLE_NOT_FOUND renders the empty-state copy and
> /api/daily is requested exactly once (query retry=false for NOT_FOUND —
> no refetch spam). Future puzzle: a won record for tomorrow's Riyadh date
> is ignored — playable today, home shows a fresh card. Double submit: two
> synchronous clicks on إرسال with a full selection record exactly one guess
> (mistakes +1 once, verified in the persisted record) — React's discrete
> event flush makes the second click a no-op on the disabled submit. House
> gates: suite 544/544, typecheck, lint, prettier clean. Both QA scripts
> (failure-states.mjs, perf-lab.mjs) stay as reusable gate tooling beside
> the M10.1 RTL sweep.
> Re-run (2026-12-02, Phase 2): scripts/qa/failure-states.mjs updated for
> Phase 2's 6-stage `/daily` bundle, `/word-connections`, and schema-v2
> persistence (plus a bad-`anonId` v2 corrupt-storage variant and Phase 2
> `TodayPuzzleCard` fresh copy). Re-verified on production `next start`:
> 0 FAIL / 15 PASS (6 corrupt variants, storage unavailable on `/daily` +
> `/word-connections`, offline interaction + recovery + offline first load,
> `/api/daily` 500 + retry recovery, 404 `DAILY_PUZZLE_NOT_FOUND` with 1 request,
> tomorrow-Riyadh record ignored, double-submit recording once with v2-only
> `localStorage`).
- [x] 10.5 Timer QA: background-tab throttling in matrix reveal.

> 10.5 notes: scripts/qa/matrix-timer.mjs against the production server.
> The 7.3 contract under test: a background tab may fire the reveal timeout
> LATE — the reveal never ends early, and the level completes correctly
> afterwards. Instrumentation installs a setTimeout/clearTimeout wrapper plus
> a MutationObserver on the grid roles before app code, so timer schedules,
> fires, clears, and phase flips carry exact timestamps. Pass 1 (natural):
> three correct levels produced three reveals, three single fires, every fire
> >= 2000ms (2000–2005ms), first input flip at 3035ms, no double fires and no
> early fire. Pass 2 (late-fire simulation, the throttled-hidden-tab
> analogue): the reveal timer forced +3s late — the lit pattern stayed on
> display the whole time (screenshot matrix-late-reveal-holding.png), the
> input phase arrived at 6023ms (late, never early), and the level still
> completed correctly after the late flip. Pass 3 (real lifecycle freeze):
> CDP Page.setWebLifecycleState frozen ~400ms into the reveal, held 3s,
> reactivated — the timer fired at 3426ms, input at 4432ms, and the level
> completed; freeze semantics match the contract (pausing can only delay the
> flip). Note: an explicit clearTimeout was never observed across three
> levels because each timer fires before its effect re-runs — the cleanup
> path exists for unmount and pattern changes, neither reachable mid-reveal
> in this flow. House gates: lint + prettier clean; the script stays as
> reusable gate tooling beside the M10.1 sweep and the M10.3/10.4 suites.
> Re-run (2026-12-02, Phase 2): scripts/qa/matrix-timer.mjs re-verified on
> production `next start` — 0 FAIL / 5 PASS (Pass 1 natural 3 levels: 3 single
> fires, 0 early fires, first flip 3038ms; Pass 2 +3000ms late-fire hold: input
> at 6033ms + level-2 advance; Pass 3 CDP `frozen`→`active`: input at 4425ms +
> level completion).
- [ ] 10.6 Deploy to Vercel: env vars, preview + prod, domain, cache headers verified.
- [ ] 10.7 Launch checklist: 60 puzzles live, disclaimer present, analytics flowing, share tested on real devices.
- [ ] 10.8 Seed pilot in communities; monitor errors.
- [ ] 10.9 Week-4 metrics read + go/iterate/stop decision; write report.

**Exit:** QA checklist green; pilot live; week-4 report delivered.
