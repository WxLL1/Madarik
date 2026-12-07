# AGENTS.md — Madarik (مدارك)

Instructions for AI coding agents working in the Madarik repository.

## 1. Project Overview

Madarik (مدارك) is a free, Arabic-only mental challenge platform focused on
short daily games, with accounts and a progression loop.

**Product principles:**
- Arabic-first, Modern Standard Arabic, RTL everywhere.
- Mobile-first, fast, accessible, and lightweight.
- Guests may play every game instantly; saving progress requires sign-in
  (Better Auth: OAuth-only via Google and GitHub when configured; email +
  password disabled).
- The database and authenticated accounts are the primary source of truth for
  user progress; localStorage holds only the analytics anon ID and
  non-essential UI preferences.
- Entertainment only. Progress is described only as in-game performance
  (streak, XP, rank, best level, score) — never as a benefit to the person.
- Daily engagement through shared puzzles, streaks, XP/ranks, daily
  challenges, and leaderboards.

**Source of truth:** The PRD defines all product requirements, game
mechanics, business rules, progression formulas, and scope. If this file
conflicts with the PRD, the PRD wins. Never invent product behavior to
resolve ambiguity.

## 2. Development Rules

Before making changes:

1. Read this file and the PRD completely.
2. Inspect the existing project structure and dependencies.
3. Understand existing implementations before modifying them.
4. Reuse existing components, utilities, and patterns.
5. Avoid unnecessary dependencies, abstractions, and refactoring.
6. Do not implement features outside the current phase without explicit approval.

**General rules:**
- Write clean, maintainable, strongly typed TypeScript.
- Prefer small, reusable components and pure functions.
- Keep game logic independent of UI components.
- Avoid `any`, duplicated logic, and unnecessary client-side state.
- Validate all external data and persisted state with Zod.
- Handle loading, error, empty, and unexpected states.
- Never use mock data as a replacement for real functionality.
- Do not leave unfinished features, placeholder implementations, or dead code.

## 3. Technology Stack

Use the following technologies:

| Area | Technology |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui + Radix UI |
| Icons | Lucide |
| Animations | Motion |
| Game Effects | canvas-confetti |
| Authentication | Better Auth (+ Kysely + pg over the project's Postgres) |
| Global State | Zustand + Persist (UI preferences + anon ID only) |
| Server Data | TanStack Query |
| Validation | Zod |
| Backend / Database | Supabase + PostgreSQL |
| Testing | Vitest |
| Hosting | Vercel |

Do not introduce alternative libraries for functionality already covered by
this stack without a clear technical justification. Better Auth, Kysely, and
pg are the mandated auth integration path for this Supabase Postgres setup.

## 4. Scope (Phase 2 — current)

Implement the following:

1. Accounts & authentication via Better Auth; guest play without saving.
2. Database-backed progress for every game (no localStorage progress).
3. XP, cognitive ranks, server streaks, adaptive difficulty, daily
   challenges, leaderboards, and the pinned achievement set.
4. New games: Mini Sudoku (4×4 → 6×6 → 9×9), Logic Grid Puzzles, N-Back
   (2-Back → 3-Back), Reverse Sequence Recall, Weekend Speed Blitz (90 s,
   combo, weekly DB leaderboard with automatic weekly reset and preserved
   personal bests).
5. Home page: hero + Featured Challenges (`لغز اليوم` at `/daily` and Weekend Speed Blitz spotlight) → account/profile/streak strip → Brain Challenges (`تحديات الدماغ`: 6 individual cards starting with `الربط اللغوي`) → Leaderboards (`speed_blitz` weekly + cumulative `xp`).
6. Pinned copy replacements (PRD §2, §5.18) and removal of every retired
   string.
7. Mobile PWA shell (`app/manifest.ts`, `public/sw.js` with `/offline` fallback
   and strict `NetworkOnly` policy for `/api/*`, mobile bottom navigation, and
   install prompt).

**Still excluded:** Cognitive Radar, hints/in-game currencies, badges beyond
the pinned achievement set, ads/subscriptions/payments, English UI, dialect
support, native app-store binaries, and offline gameplay persistence.

Do not implement excluded or later-phase functionality.

## 5. Game Logic Requirements

Game logic must be implemented as pure, independently testable functions
inside `lib/` (game engines in `lib/game/`, progression rules in
`lib/progression/`).

### Daily Puzzle (`لغز اليوم` — `/daily`) & Word Connections (`الربط اللغوي` — `/word-connections`)
- **`لغز اليوم` (`daily_puzzle`, `/daily`):** shared daily 6-stage gauntlet combining all 6 games (`word_connections`, `matrix`, `sudoku`, `logic_grid`, `n_back`, `reverse_recall`) in one run with balanced alternating difficulties (2 easy, 2 medium, 2 hard).
  - Stage-by-stage progress saved server-side (`daily_drafts`) for signed-in users and in memory for guests; 1 finished result/day (`game = 'daily_puzzle'`).
  - `sudoku` and `logic_grid` stage answers are verified server-side (`POST /api/games/daily/verify` and `finish`) without ever exposing solutions to the client.
  - All users receive the same deterministic daily bundle per Riyadh day (`Asia/Riyadh`); puzzle numbering starts from the configured launch date.
- **`الربط اللغوي` (`word_connections`, `/word-connections`):** standalone, always-available game drawing approved puzzles (`usage = 'bank'` or past `publish_date < today`), never exposing today's or future daily puzzles.
  - Exactly 16 unique words divided into 4 groups of 4; difficulty 1–4; maximum 4 mistakes; selecting >4 tiles prohibited; one-away detected; completed games reveal all groups.

Never calculate the daily puzzle date using the visitor's local timezone.

### Visual Matrix Memory
- Start with a 3×3 grid and 3 illuminated tiles.
- Display the pattern for 2 seconds.
- Grid grows 3×3 → 4×4 → 5×5 → 6×6 at levels 4/9/14.
- Support 3 lives; wrong answers reduce lives and repeat the level with a
  new pattern.
- The best level is stored server-side.

Patterns must be generated client-side.

### Mini Sudoku
- 4×4 (2×2 boxes) → 6×6 (2×3 boxes) → 9×9 (3×3 boxes); classic rectangular
  regions only.
- Unlock 6×6 after 3 solved 4×4; 9×9 after 3 solved 6×6 (server-enforced).
- **Sole runtime-generation exception:** puzzles are generated on demand on the
  server by `lib/game/sudoku-generator.ts` (`countSolutions(givens, size, 2)
  === 1`), with zero reads or writes to `sudoku_puzzles`. The solution never
  reaches the client.
- Served with an HMAC-SHA256 signed `challenge_token`
  (`lib/api/sudoku-challenge-token.ts`, carrying `nonce`, `userId`, `size`,
  `solutionHash`, `issuedAtMs`); submissions verify the token, match the
  submitted solution hash, and reject replays via `challenge_nonce`
  (`SUDOKU_ALREADY_SUBMITTED`).
- Enforce sudoku rules live (duplicates in row/column/region) and validate
  the completed solution server-side before any reward.
- Visually distinguish fixed (given) cells from editable cells — never
  color-only.

### Logic Grid Puzzles
- Sets of people/attributes (cities, colors, hobbies, pets…), 3–4 categories
  × 3–4 items, unique Arabic title, MSA clues, and a unique solution stored
  server-side (authored offline without any AI API).
- Interactive association tables with tri-state cells (unknown/yes/no),
  fully editable before submitting.
- Accept a submission only when the mapping satisfies every clue —
  implemented as equality with the stored unique solution; the bank's
  constraint-checker proves that uniqueness offline.
- `GET /api/games/logic/next` returns lightweight catalog metadata
  (`{ id, size, title, solved }`) and fetches the full `payload` only for the
  single selected puzzle; the picker supports normalized title search and
  solved filtering.

### N-Back
- Fixed 24-step sessions of Arabic letters/shapes; per-step match/no-match
  within a response window.
- ~25–30% targets; accuracy = (hits + correct rejections) / decisions.
- Start at 2-Back; three sessions at ≥ 80% accuracy promote to 3-Back
  (server-enforced; 3-Back is the ceiling).

### Reverse Sequence Recall
- Show a digit sequence (length starts at 3), hide it after
  600 ms/digit (minimum 1.5 s), require the sequence in reverse order.
- +1 length per success (cap 9); a mistake costs 1 of 3 lives and repeats
  the length with a new sequence.

### Weekend Speed Blitz
- Always available; fixed 90-second runs over a continuous stream of
  questions drawn from the expanded approved DB bank (`≥ 3,000` questions) via
  the bounded `draw_blitz_questions` Postgres RPC (`LIMIT` per tier, ≤ 160
  rows per run).
- The server issues the questions without answers and records the issued IDs.
- Per-answer posts are validated server-side (issued ID + window) and acked
  instantly — real-time score and combo never trust the client.
- Combo: consecutive correct answers; +1 bonus point after the 3rd
  consecutive; difficulty tier follows the live combo.
- Weekly leaderboard window: Sunday 00:00 → Saturday 24:00 Asia/Riyadh,
  resolved by `week_start`; personal bests are preserved forever.
- Maximum 12 runs per user per day (server-enforced).

### Progression rules (XP, ranks, streaks, challenges)
- XP is computed server-side only, inside the atomic `record_game_result`
  SQL function, within a 1,000/day cap. The client never sends XP.
- Ranks are a pure ladder over total XP (10 named ranks — PRD §5.8).
- The streak is recomputed from result days in Asia/Riyadh on every
  submission; a day counts when any qualifying result lands; it can never
  double-count.
- Daily challenges rotate deterministically by Riyadh weekday and are
  credited server-side once per user per day.
- Leaderboards are restricted strictly to **Weekend Speed Blitz** (weekly top 20) and **XP** (cumulative `total_xp` top 20); all data comes from the
  database — never from hardcoded, mock, or static entries.

### Important

Never put game rules directly inside React components. Components should
handle presentation and user interaction; game functions should handle
calculations, validation, progression, and scoring.

## 6. State Management & Persistence

**The database and authenticated accounts are the primary source of truth**
for progress, achievements, scores, streaks, XP, ranks, and account data.

- Use TanStack Query for all server data (`GET /api/daily`, `GET /api/me`,
  leaderboards, game payloads), with optimistic UI confirmed by the server.
- Zustand with the persist middleware remains **only** for the anonymous
  analytics `anonId` and non-essential UI preferences.

Storage key:

`madarik:v1` (schema version 2)

Persist:
- Anonymous UUID (analytics only).
- Non-essential UI preferences. Nothing else.

**Never persist to localStorage:** user progress, in-progress attempts,
streaks, scores, achievements, XP/rank, daily records, or account data.

Requirements:
- Validate persisted state with Zod when loading.
- Recover gracefully from corrupted or incompatible data.
- Never crash the application because of invalid localStorage.
- Keep the schema versioned.
- Avoid unnecessary localStorage writes.
- Do not store sensitive personal information.
- Signed-in users' refresh-safe in-progress state is synced server-side, not
  locally. Guests keep in-memory state only.
- At first sign-in, import existing Phase 1 local data once (best streak,
  matrix best, daily records ≤ 90 days) — Zod-validated, one device, one
  time.

## 7. Backend & Security

Use Next.js Route Handlers as the server-side boundary between the frontend
and Supabase.

**Authentication (Better Auth):**
- Server instance in `lib/auth.ts` (server-only), client in
  `lib/auth-client.ts`, catch-all route at `app/api/auth/[...all]/route.ts`.
- Connect via `AUTH_DATABASE_URL` (Supabase connection pooler) with Kysely's
  Postgres dialect; remember transaction-mode pooling disables prepared
  statements — use the session pooler or disable prepared statements.
- Social providers (Google, GitHub) are configured only when their
  credentials exist in the environment; auth is OAuth-only (`emailAndPassword`
  is disabled, with `accountLinking` enabled for trusted providers).
- Every user-data route verifies the session server-side before touching the
  database.

**Database access:**
- Supabase server-side client only for app data; the auth connection is the
  single exception.
- Never expose the service-role key to the browser.
- Never access private database tables directly from client components.
- Validate API inputs and outputs using Zod.
- All progression writes go through the atomic `record_game_result` rpc
  (service-role client).

**API requirements:**

`GET /api/daily`
- Return today's puzzle only.
- Never expose future puzzles.
- Respect the Riyadh daily boundary.
- Cache until the next Riyadh midnight.

`POST /api/events`
- Validate incoming events.
- Apply IP-based rate limiting.
- Insert events through the server-side service-role client.
- Reject unexpected event types and malformed properties.

User-data routes (`/api/me`, `/api/leaderboards`, `/api/games/*`):
- Session-guarded; Zod-validated inputs and outputs.
- Reject locked adaptive states (`ADAPTIVE_LOCKED`), forged/expired/mismatched
  Sudoku `challenge_token`s, duplicate Sudoku challenge submissions
  (`SUDOKU_ALREADY_SUBMITTED`), expired or unissued blitz question IDs, and
  out-of-window submissions.
- Sudoku guest requests (`GET /api/games/sudoku/next`) run under IP rate
  limiting with zero Supabase queries or writes.
- Guests receive honest "not saved" responses, never fabricated data.

**Supabase security:**
- No public SELECT access to puzzles or any new table.
- No public access to analytics events.
- Analytics insertion only through the server API.
- Every table — including all Phase 2 tables — has RLS enabled with no
  public policies (deny-by-default).
- Every server-only RPC (`record_game_result`, `record_blitz_answer`,
  `close_blitz_run`, `get_leaderboard`, `import_local_progress`,
  `draw_blitz_questions`, `get_logic_catalog`, `get_me_summary`,
  `get_word_connections_next`, `get_sudoku_solves`, `get_daily_state`,
  `get_blitz_state`, `get_daily_logic_candidates`, `get_nback_state`,
  `start_blitz_run`, `get_or_pin_daily_logic`, `check_rate_limit`,
  `claim_session_nonce`, and `release_session_nonce`) must use `SECURITY DEFINER`, pinned `search_path = ''`,
  and `service_role`-only `EXECUTE` privileges.
- Extend and pass the RLS verification script (`scripts/verify-supabase-rls.mjs`)
  whenever tables or RPC functions are added.

Treat all client-provided data as untrusted.

## 8. Puzzle & Content Validation

- Daily/Word Connections puzzles (`puzzles` with `usage = 'daily' | 'bank'`) are authored offline from the curated Arabic group bank (`scripts/puzzles/bank.ts`) or manual scaffolds (`puzzles:new`) without any AI API, then follow Zod + normalization validation, founder review with the 5-point checklist, `approved` only, `usage = 'bank'` for standalone `/word-connections` or `publish_date` schedule for `usage = 'daily'`.
The remaining content pipelines follow strict bank/solver rules:

**Requirements (all content):**
- Validate structure using Zod.
- For `puzzles` (`word_connections` / daily connections), `logic_grid`, and `speed_blitz`: only `approved`
  items can be published; never generate production content dynamically during
  gameplay, and never publish unreviewed content.
- **Sole runtime-generation exception (Mini Sudoku):** `sudoku` generates
  numeric-only grids dynamically on the server via `lib/game/sudoku-generator.ts`,
  proving uniqueness (`countSolutions(givens, size, 2) === 1`) before issuing
  each signed `challenge_token`. Offline `scripts/sudoku/` tools share the
  solver and clue-count windows for diagnostics and legacy bank support.
- **Logic Grid (`logic_grid`):** authored offline without any AI API via a
  two-stage hybrid flow (deterministic skeleton generator proving unique
  solutions + offline MSA wording). Every puzzle must pass normalized title
  uniqueness (`normalizeArabic`), clue-text ↔ relation term matching,
  solution satisfaction, and exhaustive `countSolutions === 1`, plus human
  review. Target bank: 60–100+ approved puzzles (30–50 per size 3×3 and 4×4).
- **Speed Blitz (`speed_blitz`):** validation scripts must independently
  recompute every answer (`recomputeAnswer`) and verify `blitzTierMatchesDifficulty`;
  batch review/approval (`--approve-batch`) requires explicit confirmation flags
  after reviewing word pools, pattern cycles, and batch samples, and
  re-validates every row before `draft → approved`. Target bank: ≥ 3,000
  approved questions (≥ 1,000 per tier / 250 per type per tier).

Arabic normalization must support:
- Removing tashkeel.
- Normalizing أ، إ، آ to ا.
- Normalizing ى to ي.
- Normalizing ة to ه.

Human review must verify linguistic correctness, unambiguous grouping,
difficulty progression, and cultural appropriateness — for daily puzzles,
logic grid items, and speed-blitz word pools/cycles/batches.

## 9. Arabic, RTL & UI Standards

This is a strictly Arabic-only application. `<html lang="ar" dir="rtl">` in
every page.

The binding UI rules live in `.opencode/skills/arabic-rtl/SKILL.md` (load it
for any UI, style, or Arabic-copy change) and in `docs/PRD.md` §2, §9, §10.

Where they disagree, the PRD wins. Never ship English UI strings or dialect.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
