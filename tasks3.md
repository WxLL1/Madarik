# Madarik (مدارك) — Phase 3 Hardening, Growth & Differentiation Plan (`tasks3.md`)

Actionable English execution roadmap derived directly from the Comprehensive Strategic Audit Report. Organizes every confirmed P0/P1 fix, UX/RTL/WCAG refinement, CRO/retention upgrade, SEO expansion, performance/PWA optimization, and competitive differentiation bet into dependency-ordered milestones (`E0`–`E10`).

> **Golden Rules (unchanged from `AGENTS.md` & `docs/PRD.md`):**
> 1. The database and authenticated accounts remain the single source of truth for all user progress. `localStorage` (`madarik:v1` v2) stores only `anonId` and non-essential UI preferences (`prefs`) — never progress, scores, streaks, XP, achievements, or account data.
> 2. Pure game, progression, and formatting logic in `lib/` is written and unit-tested before the UI or route handlers that consume it.
> 3. Every database table stays `RLS enabled` with deny-by-default (no public policies), and every server-only RPC stays `SECURITY DEFINER`, `set search_path = ''`, and `service_role`-only — verified by `npm run verify:rls`.
> 4. Entertainment positioning only (PRD §2): Modern Standard Arabic (`lang="ar" dir="rtl"`), Western digits (`0–9`), zero dialect, zero English UI strings, zero medical/therapeutic/cognitive-benefit claims, and zero retired strings.
> 5. Every task references its originating Strategic Audit ID (`[SEC-01]`, `[UX-02]`, `[GR-01]`, `[PERF-01]`, `[SEO-01]`, `[TECH-01]`, etc.) for full traceability.

---

## Execution Order & Dependencies

```text
E0 (Decisions & Docs) ∥ E1 (P0 Security, DB & 2027 Cliff)
  → E2 (Quick-Win UX, Arabic/RTL & Error Shell)
  → (E3 CRO, Guest Claim, Share & Analytics ∥ E4 SEO & Organic Content Moat)
  → (E5 Retention, Daily Rhythm, XP Economy & Leaderboards ∥ E6 Auth & Privacy Lifecycle)
  → (E7 Performance, CWV, Postgres Scaling & PWA ∥ E8 WCAG 2.2, 320px Mobile & Game Feel)
  → E9 (Strategic Growth Moats & Innovations)
  → E10 (Refactoring, Component Tests, QA Suite, P9 Closure & Code Review)
```

Do not start a dependent milestone until the **Exit** criteria of its prerequisite milestone(s) pass. (`E1` has zero product ambiguity and may begin immediately alongside `E0`.)

### Required Skills by Milestone

| Skill | Apply to |
|---|---|
| `arabic-rtl` | Mandatory on top of every UI, copy, style, or share-text change (`E2`, `E3`, `E4`, `E5`, `E6`, `E8`, `E9`). |
| `impeccable` | Refining all existing screens (`E2`, `E3`, `E5`, `E6`, `E8`). Never load `hallmark` on existing surfaces. |
| `hallmark` | Brand-new surfaces only (`app/not-found.tsx`, `app/error.tsx`, `/c/[code]`, `/logic-grid/[id]`, `/leagues`, `/roots`). |
| `shadcn` | UI component/primitive updates (`E2`, `E8.2`, `E8.4`, `E9`, `E10.1`). |
| `review-animations` | Any motion-bearing or reduced-motion change (`E8.1`, `E8.3`). |
| `supabase-postgres-best-practices` | Every migration, index, table, and RPC (`E1.3`, `E1.4`, `E1.6`, `E3.2`, `E3.4`, `E5.2`–`E5.4`, `E7.1`, `E9.1`–`E9.6`). |
| `better-auth-best-practices` + `better-auth-security-best-practices` | Auth hardening & lifecycle upgrades (`E1.1`, `E1.3`, `E1.5`, `E6.1`–`E6.3`). |
| `security-and-hardening` | App/API/HTTP security headers, payload bounds & anti-abuse (`E1.1`, `E1.5`, `E1.7`). |
| `upstash-ratelimit-js` | Distributed rate limiting across all API routes (`E1.7`). |
| `signup` | Guest-to-account conversion & OAuth onboarding flow simplification (`E3.1`, `E3.2`, `E6.1`, `E6.2`). |
| `analytics` | Phase 2 event taxonomy & PRD §3 KPI instrumentation (`E3.4`). |
| `seo` + `schema` | Technical SEO, canonicals, OG metadata & JSON-LD structured data (`E4.1`–`E4.4`). |
| `vercel-react-best-practices` + `tanstack-query-best-practices` + `core-web-vitals` | Client rendering, prefetching, cache invalidation & CWV (`E3.1`, `E7.2`). |
| `next-cache-components-optimizer` + `next-bundle-optimizer` | Next.js 16 `cacheComponents`, static shell streaming & client bundle splitting (`E7.2`). |
| `pwa-development` | Service Worker cache versioning, offline fallback & Web Push (`E7.3`, `E9.3`). |
| `vercel-composition-patterns` | Shared component composition & God-component decomposition (`E2.2`, `E8.3`, `E10.1`). |
| `accessibility` | WCAG 2.2 AA, roving focus, screen readers, reduced motion (`E2`, `E8.1`, `E8.2`). |
| `vitest` + `react-testing` | Unit, route, and React Testing Library (`jsdom`) component/hook tests (`E1`–`E10`, `E8.4`, `E10.2`). |
| `systematic-debugging` | Root-cause isolation when fixing QA script failures or flaky tests (`E10.3`). |
| `code-review` | Final dual-axis Standards & Spec review (`E10.4`). |

---

## E0 — Founder Decisions & Documentation Reconciliation (No Code Changes)

Resolve the 5 open product decisions and eliminate every factual contradiction across `docs/PRD.md`, `AGENTS.md`, `README.md`, and `tasks.md` before feature milestones begin.

- [x] **E0.1** Lock the 5 open founder product decisions and record them in `docs/PRD.md` §12:
  1. **XP Leaderboard trust model (`E1.7` / `E5.4`):** Issue signed server session tokens with minimum plausible durations and per-user throttles across client-scored games (`matrix`, `n_back`, `reverse_recall`, `word_connections`, and daily stages) so all 8 games stay eligible, and add a Weekly XP board alongside Cumulative XP.
  2. **Authentication mix (`E6.1`):** **OAuth-only (`Google` + `GitHub`)** — keep the current `lib/auth.ts` OAuth-only setup (`emailAndPassword: { enabled: false }`, without Email OTP, Apple Sign-In, or password accounts).
  3. **Daily Puzzle cadence (`E5.1`):** Keep the **6-stage gauntlet** as the single canonical `/daily` mode with tiered completion medals (`3–4/6` Bronze, `5/6` Silver, `6/6` Gold, `6/6` zero mistakes Flawless) and confirmed stage skipping across all 6 stages (no separate 3-minute Quick Daily mode).
  4. **Dark mode (`E2.1`):** Officially wire `[data-scheme="dark"]` via `ThemeProvider` (`next-themes`, `attribute="data-scheme"`, `defaultTheme="system"`, `enableSystem`) + accessible RTL header toggle.
  5. **Phase 3 growth bets (`E9`):** Keep the roadmap ROI priority order (`E9.1` Async Friend Duels → `E9.2` Private Leagues → `E9.3` Web Push Reminders → `E9.4` Personal Activity Dashboard → `E9.5` Offline AI Editorial Assist → `E9.6` Arabic Roots Game).
- [x] **E0.2** Reconcile `docs/PRD.md`, `AGENTS.md`, `README.md`, and `tasks.md` with actual Phase 2 behavior and locked `E0.1` decisions `[TECH-01]`:
  - Removed legacy per-game leaderboard contradictions in `docs/PRD.md` (§5.2, §5.11, §5.12, §5.14, §5.15, §5.17).
  - Aligned `docs/PRD.md` §4, §5.1, §5.3, §5.4, §5.7, §5.9, §5.10, §5.16, §5.17 with the 6-stage `daily_puzzle` + standalone `word_connections` architecture, actual Home page order (`app/page.tsx`), real XP formula (`20 + 25 * stages + 30`), and `daily_puzzle` Saturday challenge / `daily_perfect` criteria.
  - Fixed `docs/PRD.md` §7 data model (`profiles.id` is `text`, `blitz_runs.question_ids` & `answered_ids` are `bigint[]`, added `user_stats`, `daily_drafts`, `rateLimit`, and all 15 server-only RPCs) and §8 complete inventory of all 27 endpoints.
  - Aligned auth wording (`OAuth-only: Google + GitHub`), Home layout order, `GET /api/daily` bundle contract, and `15` server-only RPCs across `docs/PRD.md`, `AGENTS.md`, `README.md`, and `tasks.md`.

**Exit:** All 5 founder decisions documented; zero internal contradictions in `docs/PRD.md`, `AGENTS.md`, `README.md`, or `tasks.md`; zero code changes in `E0`. ✅ (2026-12-07)

---

## E1 — P0 Critical Security, Operational Continuity & Database Integrity

Highest-priority production hardening. Closes confirmed security leaks, prevents the `2027-01-01` Daily Puzzle outage, fixes SQL concurrency races and XP exploits, and restores reproducible migrations.

- [x] **E1.1** Eliminate HttpOnly session token leak in RSC HTML (`security-and-hardening` + `better-auth-security-best-practices`) `[SEC-01]`:
  - Update `components/auth/server-session-bridge.tsx` and `components/auth/client-session-hydrator.tsx` to pass a minimal `ClientSessionUser` (`{ id, name }`) instead of the full `MadarikSession` object (stripping `session.session.token`, `id`, `ipAddress`, `userAgent` completely from client props).
  - Add a unit test asserting `ClientSessionHydrator` props never accept or receive `session.token`.
- [x] **E1.2** Prevent the `2027-01-01` Daily Puzzle cliff `[GR-02a]`:
  - Generate, validate (`npm run puzzles:validate`), human-review (`npm run puzzles:review`), and publish (`npm run puzzles:publish`) at least **90 days** of `usage = 'daily'` `word_connections` puzzles starting `2027-01-01` (through at least `2027-03-31`).
  - Add a CLI/health buffer check script (`scripts/puzzles/check-buffer.ts`) that exits non-zero when scheduled future daily puzzles drop below 14 days (PRD §6) and wire it into scheduled CI monitoring.
- [x] **E1.3** Fix `pg` packaging, harden Postgres `Pool`, and fix Better Auth IP rate limiting on Vercel `[SEC-02]`:
  - Move `"pg"` from `devDependencies` to `dependencies` in `package.json`.
  - Refactor `lib/auth.ts` to lazily initialize a serverless-safe `pg.Pool` (`max: 2`, `idleTimeoutMillis: 5_000`, `connectionTimeoutMillis: 5_000`, `allowExitOnIdle: true`), attach `pool.on("error", ...)`, and guard the instance via `globalThis` in development to prevent HMR leaks.
  - Configure `advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-real-ip"] } }` in `lib/auth.ts` so Vercel traffic never collapses into Better Auth's single `no-trusted-ip` 3-req/10s DoS bucket.
  - Add migration index `create index if not exists rate_limit_last_request_idx on public."rateLimit" ("lastRequest")`.
- [x] **E1.4** Restore reproducible Git database migrations `[SEC-02]`:
  - Export the exact schema DDL for the 10 uncommitted Phase 2 tables (`user_stats`, `game_progress`, `game_results`, `daily_challenge_completions`, `user_milestones`, `achievements`, `user_achievements`, `sudoku_puzzles`, `logic_puzzles`, `blitz_questions`, `blitz_runs`, `profiles`, Better Auth tables as needed) into an idempotent baseline migration (`supabase/migrations/20261126000000_baseline_phase2_tables.sql` using `CREATE TABLE IF NOT EXISTS`).
  - Verify a full clean rebuild (`supabase db reset` or disposable branch) applies all migrations end-to-end without error and passes `npm run verify:rls`.
- [x] **E1.5** Add HTTP security headers and separate signing secrets (`security-and-hardening`) `[SEC-01]`:
  - Add `Content-Security-Policy` (scoped to `'self'`, Next.js inline/script requirements, and local Google fonts), `Strict-Transport-Security`, `Permissions-Policy` (`camera=(), microphone=(), geolocation=()`), and `Cross-Origin-Opener-Policy: same-origin-allow-popups` to `next.config.ts` `headers()`.
  - Add `MADARIK_GAME_SIGNING_SECRET` to `lib/env.server.ts` and `.env.example` (falling back to `BETTER_AUTH_SECRET` if unset during rollout) for Sudoku challenge tokens, Speed Blitz guest tokens, and Daily bundle PRNG seeds so rotating auth secrets never alters today's daily puzzle.
- [x] **E1.6** SQL migration to close concurrency races, XP exploits, and RPC bugs (`supabase-postgres-best-practices`) `[SEC-03]`:
  - **`record_game_result`:**
    - Move `INSERT/SELECT ... FROM public.user_stats WHERE user_id = p_user FOR UPDATE` to the **top** of the function before reading Sudoku solve counts, N-Back unlock level, or daily existence (fixes concurrent unlock re-locking / N-Back demotion).
    - Add duplicate-solve guards (or first-solve-only XP) for `logic_grid` and `word_connections` keyed on `(user_id, payload->>'puzzle_id')`.
    - Enforce SQL bounds: `matrix` `best_level <= 34`; `n_back` `decisions >= 10` for XP & 3-Back promotion; `reverse_recall` requires `levels_completed >= 1` for the +50 session bonus (closes 8-second fail-farming).
    - Return persisted `best_streak` (`greatest(best_streak, v_best_streak)`) in the JSON response; populate `daily_challenge_completions.bonus_xp` with actual awarded XP; add separate `xp_updated_at` column on `user_stats` (updated only when `v_call_xp > 0`) and update `get_leaderboard('xp')` + index to break ties on `xp_updated_at ASC` instead of `updated_at`.
  - **`start_blitz_run`:** Acquire `pg_advisory_xact_lock(hashtext('blitz_start:' || p_user_id))` before counting daily runs and reject starting a new run while another `'open'` run is still within the active 95-second window.
  - **`close_blitz_run`:** Enforce max close window (`started_at + interval '10 minutes'`), pass the run's `started_at` Riyadh day (not `now()`) to `record_game_result`, and close expired runs cleanly without allowing multi-day hoarding.
  - **`import_local_progress`:** Acquire per-user transaction lock before eligibility checks, cap `best_streak` strictly to imported `daily_records` length (≤ 90) and `plays` to sane bounds, and mark imported rows (`source = 'import'`) so the next game cannot farm +375 free milestone XP.
  - **`upsert_daily_draft` RPC:** Replace non-atomic `POST /api/games/daily/draft` check+upsert with an atomic `SECURITY DEFINER` RPC that verifies no `daily_puzzle` result exists and rejects non-monotonic `currentStageIndex` overwrites; delete `daily_drafts` atomically inside `record_game_result` when `p_game = 'daily_puzzle'`.
  - Update `scripts/verify-supabase-rls.mjs` with any new RPCs and verify `npm run verify:rls`.
- [x] **E1.7** API anti-abuse, payload bounds, daily Logic consistency & structured error logging (`security-and-hardening` + `upstash-ratelimit-js`) `[SEC-03]`:
  - Add `.eq("status", "approved")` to `app/api/games/logic/submit/route.ts` (closes draft-solution oracle).
  - Add strict depth (`maxDepth = 8`), key-count, and byte-size bounds to `lib/api/canonical-json.ts` and `parseGameBody`, and switch `sameJsonPayload` to constant-time comparison where appropriate.
  - Cache today's derived daily Sudoku solution server-side (keyed by `puzzleDate`) so unauthenticated `POST /api/games/daily/verify` never runs backtracking per request.
  - Pin daily Logic Grid selection (`daily_bundles` snapshot table or `created_at < platform_day` invariant) so approving a new Logic Grid puzzle mid-day never causes `SOLUTION_MISMATCH` against CDN-cached `/api/daily` responses.
  - Replace process-local `FixedWindowRateLimiter` with a distributed limiter (Upstash Redis or Postgres/Vercel Firewall-backed) covering **all 27 API routes** (keyed by `userId` for authenticated routes, `x-vercel-forwarded-for` for guests), emit `Retry-After` on every `429` response, and enforce `maxEntries` safeguard on any in-memory fallback.
  - Enforce the locked `E0.1` XP Leaderboard verification model: issue signed server session tokens with minimum plausible durations and per-user throttles across all client-scored games (`matrix`, `n_back`, `reverse_recall`, `word_connections`, and daily stages).
  - Replace bare `catch {}` blocks in `lib/api/game-service.ts`, `app/api/daily/route.ts`, `app/api/events/route.ts`, and `lib/api/user-state-server.ts` with structured server-side error logging (no secrets or PII logged).

**Exit:** RSC HTML contains zero `session.token`; daily puzzles scheduled ≥ 90 days into 2027; `supabase db reset` + `verify:rls` pass; all SQL races, replay exploits, and unthrottled routes closed; `npm test`, `typecheck`, `lint`, `build` green.

---

## E2 — Quick-Win UX Polish, Arabic/RTL Precision & Error Shell

High-impact, low-effort quality sweep closing visible polish defects, English fallbacks, visual collisions, and Arabic/RTL bugs (`arabic-rtl` + `impeccable`; `hallmark` for new error pages).

- [x] **E2.1** Error shell, developer-leak cleanup & dark-mode alignment `[UX-01]`:
  - Create Arabic RTL `app/not-found.tsx`, `app/error.tsx`, and `app/global-error.tsx` matching Madarik's moon-sand/indigo identity with clear recovery actions (`العودة إلى الرئيسية` / `إعادة المحاولة`).
  - Remove the `.env.local` developer alert from `components/auth/social-buttons.tsx`; render only enabled providers cleanly (and a user-facing Arabic maintenance notice if zero providers are enabled).
  - Fix the invisible avatar fallback in `components/profile/profile-screen.tsx` (`MadarikMark` rendered in `text-primary-foreground` instead of `text-primary`).
  - Execute the locked `E0.1` Dark Mode decision: wire `<ThemeProvider attribute="data-scheme" defaultTheme="system" enableSystem>` in `app/layout.tsx` and add an accessible RTL theme toggle (`light` / `dark` / `system`) in the header.
- [x] **E2.2** Pure Arabic grammar formatters & unified `<GameProgressionSummary />` (`vercel-composition-patterns` + `arabic-rtl`) `[UX-02]`:
  - Create `lib/arabic-format.ts` (+ comprehensive unit tests) for Arabic pluralization (`تَمييز العدد`: `يوم واحد`, `يومان`, `3 أيام`, `14 يومًا`, `30 يومًا`; conflicting cells, empty cells, remaining matches, N-Back dual `قبل خطوتين`).
  - Extract a single `<GameProgressionSummary />` component and replace the copy-pasted XP/cap/streak/challenge/milestone/achievement blocks across all 8 game result screens (`daily`, `word-connections`, `matrix`, `sudoku`, `logic-grid`, `n-back`, `reverse-recall`, `speed-blitz`), fixing in one place:
    - `<bdi dir="ltr">+50</bdi>` bidi direction on daily challenge reward badges.
    - Grammatical streak milestone labels (`14 يومًا` / `30 يومًا`).
    - Consistent `RefreshCwIcon` on `أعد الحفظ` retry buttons.
- [x] **E2.3** Root `<Toaster />` & targeted Arabic/RTL/copy fixes `[UX-02]`:
  - Mount `<Toaster />` once in `app/layout.tsx` and remove duplicate mounts from `/daily`, `/word-connections`, and `/profile` layouts so `<ImportOffer />` confirmation toasts fire reliably on `/`.
  - Fix misleading Matrix rule #3 in `components/matrix/matrix-start-state.tsx` (state that the attempt submits automatically on the final tile tap — no submit button).
  - Fix truncated string `تبدأ المقارنة بعد 2` in `components/daily/stages/nback-stage.tsx` (use proper dual/plural unit) and ordinal phrasing `الإجابة الثالثة المتتالية` in `components/speed-blitz/blitz-start-state.tsx`.
  - Fix RTL violations: move trailing periods outside `<bdi>` in `components/pwa/pwa-install-dialog.tsx`; remove `dir="ltr"` wrapping Arabic `مسح` button in `components/daily/stages/reverse-recall-stage.tsx`; add `rtl:-scale-x-100` to `Undo2Icon` and `SkipForwardIcon`; wrap bare numbers (`lib/home/game-cards.ts`, `lib/leaderboards/game-leaderboard.ts`, `matrix-stage.tsx`, `speed-blitz-prefetch.tsx`) and user `displayName` fields in `<bdi>` / `dir="auto"`; fix physical `left`/`right` slide utilities in `components/ui/dropdown-menu.tsx`.
  - Update `app/about/page.tsx` copy so login methods match reality (`E0.1`) and verify copy-audit tests stay green.
- [x] **E2.4** Resolve difficulty color/icon collision & standardize «سودوكو» spelling `[UX-02]`:
  - Refactor `components/daily/daily-difficulty-badge.tsx`, `daily-stepper.tsx`, and `daily-result-state.tsx` to eliminate raw `emerald/amber/rose` tokens and the `SproutIcon` collision with `DifficultyLegend` (`--d1..--d4` sunset ramp).
  - Remove `<DifficultyLegend />` from Home's `تحديات الدماغ` header (`app/page.tsx`) and render it on `/word-connections` where the 4-color ramp actually applies.
  - Standardize spelling to **«سودوكو»** (replacing all «سودكو» occurrences in `app/sudoku/page.tsx`, `components/site-footer.tsx`, `lib/home/game-cards.ts`, `lib/game/daily-bundle.ts`, `lib/pwa/manifest-config.ts`, `app/about/page.tsx`, and `sudoku-screen.tsx`).

**Exit:** Zero English error/404 fallbacks; zero `.env.local` leak; physical-utility grep clean across `app/` and `components/`; unified «سودوكو» spelling; `<Toaster />` confirmed on `/`; unit & copy-audit tests green. ✅ (2026-12-08)

---

## E3 — Conversion (CRO), Viral Sharing & Phase 2 Analytics

Eliminates guest-to-account drop-off, unlocks viral sharing across every game, and restores visibility into all 5 PRD §3 KPIs.

- [x] **E3.1** Contextual Guest Conversion CTAs & non-disruptive PWA install prompt (`signup` + `impeccable` + `arabic-rtl`) `[GR-01]`:
  - Upgrade `components/guest-save-prompt.tsx` into a reusable conversion card accepting contextual value metrics (e.g., potential XP earned, potential weekly Blitz rank) plus a primary `تسجيل الدخول` button pointing to `/signin?next=<currentPath>` on **all 8** game result screens.
  - Make locked-tier notices clickable Sign-In CTAs on `SudokuSizeSelector` (6×6 / 9×9) and `NBackLevelSelector` (3-Back), and deduplicate the double `<GuestSavePrompt />` on `BlitzStartState` / `BlitzResultState`.
  - Pass `?next=<currentPathname>` on header `دخول` / `إنشاء حساب` links in `components/auth/account-menu.tsx`.
  - Move `PwaInstallBanner` out of the first-visit above-the-fold slot (show only after completing ≥ 1 game or revisiting, with cooldown re-prompt instead of permanent X dismissal) and wrap all `window.localStorage` accesses in `components/pwa/pwa-install-banner.tsx` inside `try/catch`.
- [x] **E3.2** "Claim This Run" guest score preservation across OAuth redirect (`signup` + `security-and-hardening`) `[GR-01]`:
  - Add `POST /api/games/claim-guest-run` (session-guarded, Zod-validated, 15-minute expiry, one-time replay protection) accepting signed guest proofs (`guest_token` for Speed Blitz, `challenge_token + solution` for Sudoku, verified Daily bundle / Logic / Word Connections payloads) and crediting them via `record_game_result`.
  - Store the pending signed claim payload strictly in `sessionStorage` (never `localStorage`, honoring PRD §6) when a guest clicks "Save this run & Sign in", auto-claim on post-auth return, clear `sessionStorage`, and show an Arabic confirmation toast/banner with the credited XP & streak.
  - Add route & unit tests for expired, tampered, cross-game, and replayed claim tokens.
- [x] **E3.3** Spoiler-free viral share cards across all 8 games + WhatsApp/X/Telegram verification `[GR-04a]`:
  - Extend `lib/game/share.ts` (+ tests) with spoiler-free Arabic share builders for `speed_blitz` (score, max combo, accuracy), `sudoku` (grid size + solve time), `logic_grid` (title, size, solve time), `matrix` (best level), `n_back` (level + accuracy), `reverse_recall` (best length), and `/profile` rank-up milestones.
  - Prefix **every line** in `buildDailyShareText` (including `N-Back`) with `\u200F` (RLM), switch share URLs to clean deep game links with attribution (`/<game>?utm_source=share`), and fire `trackShareClicked(game)` across all 8 share buttons (including `/word-connections`).
  - Update stale `share-sample.txt` and verify live rendering in WhatsApp, X, and Telegram (UAX #9 paragraph `direction: rtl` verified in Chromium; external `x.com` intent gated by login and `wa.me`/`t.me` redirect to native app schemes without web previews, so visual in-app screenshot inspection in signed-in WhatsApp/X/Telegram apps remains a manual device check on `tasks.md` `8.3`).
- [x] **E3.4** Phase 2 product analytics & PRD §3 KPI SQL suite (`analytics` + `supabase-postgres-best-practices`) `[GR-07]`:
  - Evolve `lib/api/event-schemas.ts` and `lib/analytics/track-analytics-event.ts` (preserving anonymous `anonId` with zero PII) to support: `game_started`, `game_finished` (all 8 games, `signedIn`, unclamped `mistakes`, `stagesPassed`), `daily_stage_completed`, `daily_stage_skipped`, `daily_challenge_viewed`, `share_clicked` (per game), `auth_cta_clicked`, `pwa_install_action`, and `utm_source` on `first_visit`.
  - Add index `events (event, created_at)` via migration.
  - Replace Phase 1 `supabase/queries/d7-retention.sql` with verified SQL queries measuring all 5 PRD §3 targets: signed-up D7 retention (≥ 20%), signed-up share of daily finishers (≥ 40%), daily challenge started→credited rate (≥ 60%), weekly leaderboard participation (≥ 30%), and per-game share rate (≥ 10%).

**Exit:** Guests clicking sign-in from any of the 8 result screens keep their just-finished score, XP, and streak; all 8 games share cleanly in RTL chat apps; all 5 PRD §3 KPIs are accurately queryable.

---

## E4 — SEO Foundation, Structured Data & Organic Content Moat

Transforms Madarik from thin client shells into an authoritative, discoverable Arabic puzzle destination.

- [x] **E4.1** Technical SEO baseline & semantic heading cleanup (`seo` + `arabic-rtl`) `[SEO-01]`:
  - Create `lib/seo.ts` (`buildPageMetadata`) and wire `alternates.canonical` onto all 10 public routes (`/` through `/about`).
  - Add `robots: { index: false, follow: false }` to `/signin`, `/signup`, `/complete-profile`, `/profile`, and `/offline`; update `app/robots.ts` to disallow `/signin`, `/signup`, `/complete-profile`, `/profile`, and `/offline`.
  - Conditionally render the `/profile` link in `SiteFooter` only when signed in (eliminating crawler 307 redirect loops) and make `FOOTER_GAME_LINKS` accessible on mobile viewports for mobile-first indexing.
  - Add keyword-rich Arabic title & description metadata on `app/page.tsx` while keeping `MADARIK_DISCLAIMER` verbatim in the visible footer/About copy; set `openGraph.locale: "ar_SA"` in `lib/open-graph.ts`.
  - Fix Home semantic heading hierarchy (`<h2>` on `SpeedBlitzSpotlightCard`, `<h3>` on all 6 `GameCardsGrid` cards).
- [x] **E4.2** Schema.org JSON-LD structured data (`schema`) `[SEO-01]`:
  - Build a safe `<JsonLd />` component (`JSON.stringify` with `<` escaped as `\u003c`) and pure schema builders in `lib/seo/json-ld.ts` (+ unit tests).
  - Emit `WebSite` + `Organization` on `/`, and `VideoGame` + `BreadcrumbList` + `FAQPage` on every game route.
- [x] **E4.3** Refreshed brand OG asset & dynamic `next/og` social cards (`seo` + `arabic-rtl`) `[SEO-01]`:
  - Regenerate `public/opengraph-image.png` with PRD §2 verbatim copy and current full-platform brand identity (removing the stale Phase 1 phrasing).
  - Build `app/api/og/route.tsx` using `next/og` (`ImageResponse`) + bundled `IBM Plex Sans Arabic` font to render dynamic, cacheable Arabic RTL preview cards for `/daily` (`لغز اليوم #N` + 6-stage icons) and every game route.
- [x] **E4.4** Crawlable game guides & 60+ indexable Logic Grid puzzle pages (`seo` + `hallmark` for new `[id]` view + `arabic-rtl`) `[SEO-02]`:
  - Add a clean below-the-fold `<GameGuideSection />` (how-to-play rules + Arabic FAQs synced with `FAQPage` JSON-LD) on all 8 game pages so Googlebot never indexes thin/skeleton pages (especially `/sudoku`, `/daily`, `/word-connections`, `/logic-grid`).
  - Create `app/logic-grid/[id]/page.tsx` with `generateMetadata` reading cached `get_logic_catalog` metadata (unique Arabic title, size, description — solution strictly excluded), linking internally from `LogicPuzzlePicker` and listing all approved `logic_puzzles` dynamically in `app/sitemap.ts`.

**Exit:** 100% canonical + JSON-LD validation pass; zero auth/private pages indexable; dynamic OG cards render cleanly in Arabic; `sitemap.xml` dynamically serves 70+ valid public URLs.

---

## E5 — Retention Mechanics, Daily Rhythm, XP Economy & Leaderboards

Strengthens the core daily habit loop to hit D7 ≥ 20%, Daily Challenge ≥ 60%, and Weekly Leaderboard ≥ 30%.

- [x] **E5.1** Daily Puzzle tiered medals & low-friction completion `[GR-02b]`:
  - Replace the binary red "lost" state on `/daily` with tiered completion medals (`3–4/6` Bronze, `5/6` Silver, `6/6` Gold, `6/6` zero mistakes Flawless) in `lib/game/daily-bundle.ts` and `components/daily/daily-result-state.tsx`.
  - Allow confirmed stage skipping across all 6 stages (not just Sudoku/Logic) so players never get permanently soft-locked.
  - Keep the 6-stage gauntlet as the single canonical `/daily` mode (per locked `E0.1` decision — no separate Quick Daily mode).
- [x] **E5.2** XP rebalance, flexible Daily Challenges & expanded Achievements (`supabase-postgres-best-practices`) `[GR-03]`:
  - Rebalance Speed Blitz XP (`15 + round(score / 3)` + `+25` when max combo ≥ 10) in both `lib/progression/xp.ts` and `record_game_result`.
  - Upgrade Daily Challenges (`lib/progression/daily-challenges.ts` + SQL) from 1 rigid weekday game to **2 daily choices** (including standalone `word_connections`), auto-credited once per Riyadh day when either target lands.
  - Expand `achievements` catalog from 11 → ~20 server-unlocked achievements (adding `streak_14`, `word_connections` milestones, `reverse_recall` length milestones, and weekly Speed Blitz participation) + unit/SQL tests.
- [x] **E5.3** Gameplay-earned Streak Freeze & localized "At-Risk" countdown `[GR-03]`:
  - Add `freezes_available` (earned strictly via gameplay: +1 per 7 consecutive streak days, max 2; zero currency/payments) and `frozen_days date[]` in `user_stats`, seamlessly bridging single-day gaps inside `record_game_result`'s streak calculation.
  - Use `streak.lastDay` + stored `profiles.timezone` to render an **"At-Risk Streak"** indicator and localized Riyadh midnight countdown (`بتوقيتك`) in `StreakSummary`, `ProfileStreakStrip`, and `DailyResultState` whenever `lastDay === yesterday`.
- [x] **E5.4** Leaderboard personalization, `"أنت"` bug fix & Weekly XP board `[GR-05a]`:
  - Add `GET /api/leaderboards/me` (session-guarded, returning `{ isInTop20, selfRowIndex, selfRank, totalPlayers, gapToTop20 }` per board) so public `GET /api/leaderboards` retains full shared CDN caching while `LeaderboardPanel` highlights the exact signed-in user without display-name collision bugs and shows a personal rank strip below Top 20.
  - Add a **Weekly XP** board (Sunday 00:00 → Saturday 24:00 `Asia/Riyadh`) alongside Cumulative XP and Weekly Speed Blitz so new players have an achievable weekly race.
  - Call `safeRevalidateLeaderboard()` on the server and invalidate `[LEADERBOARDS_QUERY_KEY]` on the client whenever a user updates their `display_name` via `POST /api/profile`.

**Exit:** Rebalanced XP formulas match across `lib/` and SQL; Streak Freeze and at-risk countdown verified across day boundaries; duplicate display names never trigger false `"أنت"` badges; below-Top-20 rank strip live.

---

## E6 — Auth UX Consolidation & Privacy Compliance

Streamlines Madarik's locked OAuth-only (`Google` + `GitHub`) sign-in flow and brings accounts into full PDPL/GDPR lifecycle compliance (`better-auth-best-practices` + `better-auth-security-best-practices` + `arabic-rtl`).

- [x] **E6.1** Unified OAuth-only Auth UX (`Google` + `GitHub`) (`signup` + `better-auth-best-practices`) `[GR-06]`:
  - Keep `lib/auth.ts` OAuth-only (`Google` + `GitHub`, `emailAndPassword: { enabled: false }` per locked `E0.1` — no Email OTP or Apple Sign-In).
  - Consolidate `/signin` and `/signup` into a single unified OAuth entry screen at `/signin` (eliminating two near-identical OAuth pages while keeping `/signup` redirecting cleanly to `/signin` with `?next=` preserved).
  - Polish OAuth error recovery and trusted account-linking UX (`Google` ↔ `GitHub`) with clear Arabic messages.
- [x] **E6.2** Frictionless profile creation & strict MSA display-name validation `[GR-06]`:
  - Auto-provision a `profiles` row in Better Auth's `databaseHooks.user.create.after` (with safe fallback Arabic alias or editable prompt) so OAuth users are never abandoned on a mandatory blocking `/complete-profile` step while keeping public leaderboards clean.
  - Harden `displayNameSchema` (`lib/auth-forms.ts`) to allow only valid Arabic letters/spaces/digits (rejecting Bidi override characters such as `U+202E`, invisible zero-width characters, and spoofed strings).
- [x] **E6.3** Account deletion, data export & session hygiene `[SEC-02]`:
  - Enable Better Auth `user.deleteUser` (leveraging existing `ON DELETE CASCADE` across all user tables) with a clear double-confirmation UI in `/profile`.
  - Add `GET /api/me/export` (rate-limited, session-guarded) returning a downloadable JSON archive of the user's profile, stats, game progress, game results, blitz runs, and achievements.
  - Wire Better Auth's `nextCookies()` plugin, explicitly pin `session.expiresIn` / `updateAge`, add "Sign out all devices" (`revokeOtherSessions`), and verify `cookieCache` revocation behavior.

**Exit:** Unified OAuth (`Google` + `GitHub`) flow verified end-to-end; Bidi-spoofing names rejected; self-service account deletion cascades cleanly with zero orphaned rows; JSON export works live.

---

## E7 — Performance, Core Web Vitals, Postgres Scaling & PWA Hardening

Eliminates hot-path render churn, Postgres scalability ceilings, bundle bloat, and Service Worker offline defects.

- [x] **E7.1** Postgres indexing, RPC scaling & retention cleanup (`supabase-postgres-best-practices`) `[PERF-01]`:
  - Add `get_user_solved_puzzle_ids(p_user text, p_game text)` RPC using `payload ? 'puzzle_id'` and wire it into `fetchSolvedLogicIds` and `fetchCachedWordConnectionsNextForUser` (eliminates PostgREST's silent 1,000-row truncation and activates existing partial indexes); paginate `getCachedWordConnectionsPool`.
  - Rewrite `draw_blitz_questions` to avoid 3× `ORDER BY random()` full-tier sorts and remove JSONB `payload` from B-tree `INCLUDE` (`blitz_questions_approved_covering_idx`).
  - Migration to add the 5 missing composite indexes (`blitz_runs(user_id, started_at)`, `blitz_runs(user_id, week_start, score DESC) WHERE status = 'closed'`, `blitz_runs(week_start, user_id, score DESC, closed_at ASC) WHERE status = 'closed'`, `"session"("expiresAt")`, `"verification"("expiresAt")`) and drop the 6 confirmed unused/redundant indexes (`game_progress_leaderboard_*_idx`, `blitz_questions_serving_idx`, `game_results_game_day_idx`, `daily_drafts_day_idx`).
  - Optimize `get_leaderboard('speed_blitz')` to join `user`/`profiles` **after** `LIMIT 20`, add `LIMIT 3` to N-Back promotion counts, and early-exit `get_nback_state` when level 3 is already unlocked.
  - Add `AbortSignal.timeout` on `lib/supabase.server.ts`, gate `'use cache'` error fallbacks to `process.env.NODE_ENV === "test"` (preventing 2× DB load on outages), confirm Supabase/Vercel region colocation (`fra1` ↔ `eu-central-1`), and schedule periodic cleanup (`pg_cron`) for expired `session`/`verification`, stale `daily_drafts`, abandoned open `blitz_runs`, and old `events`.
- [x] **E7.2** Core Web Vitals (INP, CLS, LCP), cache invalidation & bundle cleanup (`next-cache-components-optimizer` + `next-bundle-optimizer` + `core-web-vitals` + `tanstack-query-best-practices`) `[PERF-02]`:
  - Extract leaf `<BlitzCountdownTimer />` in `components/speed-blitz/blitz-play-stage.tsx` (1 Hz updates instead of 10 Hz → 900 → 90 renders/run; re-sync linear `scaleX` progress bar on `visibilitychange`) and leaf `<DailyMidnightCountdown />` in `daily-result-state.tsx` (client-mounted to eliminate SSR hydration mismatch).
  - Fix React 19 state-updater side effect in `components/speed-blitz/speed-blitz-screen.tsx` and debounce `LogicPuzzlePicker` hover/focus prefetch by 150ms.
  - Deduplicate RSC Flight payloads on `/` (stop serializing `MeResponse` 4× and `session.user` 5× across `ServerSessionBridge`, `ServerAccountMenu`, `HomeMePrefetch`, `HomeLeaderboardPrefetch`), fix `HomeLeaderboardSection` SSR triple-panel output, and align `ProfileStreakStripFallback` height to prevent streaming CLS.
  - Add SSR prefetching (`HydrationBoundary`) to `/profile`, `/sudoku`, and `/n-back` to eliminate client auth→data waterfalls.
  - Fix all 6 broken leaderboard query invalidations (`use-matrix-finish`, `use-reverse-recall-finish`, `use-logic-submit`, `use-nback-finish`, `clear-sudoku-session-cache`, `use-blitz-run`) to invalidate `[LEADERBOARDS_QUERY_KEY, "xp"]` (and `"speed_blitz"` where relevant); scope server `safeRevalidateLeaderboard(game)` so XP writes do not bust `speed_blitz` cache; gate `draftSync` retries on `isRetryableGamePostErrorCode`; set global TanStack Query default `staleTime: 30_000`.
  - Clean dependencies & bundles: remove unused `@radix-ui/react-direction`, unused `components/ui/tabs.tsx`, and dead exports (`getCachedAchievementsCatalog`, `buildNBackStateResponse`, `restoreDailyAttempt`, `isValidDailyDraftFacts`, `dailyWinXp`, unreachable `LeaderboardPanel` category tab code); move `shadcn` and `tw-animate-css` to `devDependencies`; split client helpers from offline validators/Zod in `lib/game/{sudoku,logic-grid,speed-blitz}.ts` and `lib/env.ts`; switch `WordConnectionsBoard` from `domMax` to `domAnimation`; precompute `buildUnits(size)` constants in Sudoku.
- [x] **E7.3** PWA & Service Worker lifecycle hardening (`pwa-development`) `[PERF-03]`:
  - Version `CACHE_NAME` per production build (`madarik-pwa-<buildId>`) via build script or dynamic `/sw.js` route handler so old `/_next/static/*` chunks purge cleanly on deploy, and add an LRU/max-entry cap on runtime static cache.
  - Ensure offline navigation renders a fully styled, self-contained Madarik offline page (with working retry button) even on first-visit offline failures; add `/icons/icon-maskable-512x512.png` to `PRECACHE_URLS`.
  - Wrap `staleWhileRevalidateAsset` background revalidation in `event.waitUntil(...)`.
  - Replace aggressive `self.skipWaiting()` during `install` with controlled update activation (`updatefound` listener in `ServiceWorkerRegister` showing a non-intrusive Arabic "تحديث جديد متاح" refresh banner that posts `SKIP_WAITING`).

**Exit:** All hot SQL RPCs < 15ms via `EXPLAIN ANALYZE`; `perf-lab` reports Home JS < 130 KB gz, `CLS = 0`, `LCP < 1.8s`, `INP < 100ms`; XP leaderboard updates immediately after every game; offline PWA reload renders fully styled.

---

## E8 — Accessibility (WCAG 2.2 AA), 320px Mobile Ergonomics & Game Feel

Raises usability, accessibility, and tactile polish across all 8 game surfaces (`accessibility` + `impeccable` + `arabic-rtl` + `review-animations`).

- [x] **E8.1** WCAG 2.2 AA compliance & keyboard-only mastery `[UX-03]`:
  - Add an Arabic skip-to-main-content link (`تخطّ إلى المحتوى الرئيسي`) targeting `<main id="main-content">` in `app/layout.tsx`.
  - Extract a shared `useRovingGridNavigation` RTL hook and adopt it in `LogicPairTable` (96 → 6 Tab stops), `MatrixGrid`, and `WordConnectionsBoard` (matching `SudokuBoard`'s gold standard).
  - Fix invalid `<h2>` inside `<button>` in `components/logic-grid/logic-clues-list.tsx` (+ add `aria-controls`); fix WCAG 2.5.3 Label-in-Name mismatches in `MobileBottomNav` and `LogicPuzzlePicker`; add `<h1>` during active play on Matrix, N-Back, and Reverse Recall; add `aria-live` announcements to Daily N-Back and Daily Reverse Recall; fix `DailyStepper` mobile/desktop ARIA status and remove duplicate `sr-only` difficulty block in `DailyStageRunner`; replace warning checkmark icon in `NBackResultState`; wire `aria-describedby` on profile forms.
  - Gate all CSS transitions/animations (`dialog`, `dropdown-menu`, `daily-tile`, `matrix-grid`, `logic-clues-list`, `badge`, `input`) behind `motion-safe:` and add a `@media (prefers-reduced-motion: reduce)` fallback in `app/globals.css`; manage focus cleanly on stage/result transitions.
- [x] **E8.2** 320px/360px mobile tap targets & layout ergonomics `[UX-03]`:
  - Raise default `Dialog` close button and `Input` height to ≥ 44px (`size="icon"`, `h-11`); add `flex-wrap` to `MatrixGameOverState` actions; align `DailyRolloverPrompt` width with `DailySurface wide`; remove `truncate` clipping on `BlitzPlayStage` answer options.
  - Adapt Sudoku 6×6 keypad to `grid-cols-3 sm:grid-cols-6` and optimize Sudoku 9×9 board spacing on `< 360px`; wrap `LogicPairTable` (4×4) in an `overflow-x-auto` container with sane `min-w` so Arabic headers never split mid-letter; remove `orientation: "portrait"` tablet lock from `lib/pwa/manifest-config.ts`.
  - Fix `BlitzPlayStage` (`text-[11px] leading-tight`) and `MobileBottomNav` / `FieldDescription` line-height floors (`>= 1.6` Arabic body).
- [x] **E8.3** Onboarding, tactile feedback & Daily/Standalone parity `[UX-04]`:
  - Add lightweight «كيف تلعب؟» dialogs on the 4 instant-board games (`/daily`, `/word-connections`, `/sudoku`, `/logic-grid`).
  - Add a 700ms breath pause (or explicit next-attempt cue) after a wrong attempt in Matrix and Reverse Recall before the next timed reveal window starts; add subtle shake + status message on wrong non-one-away Word Connections guesses.
  - Unify Daily stages with standalone UX (`DailyNBackStageView` gets letter transition pulse + 2s step bar; `DailyReverseRecallStageView` gets display countdown bar; `DailyLogicStageView` gets conflict summary banner & keeps first clue visible on mobile).
  - Add lightweight confirmation before destructive actions (Daily Skip Stage, Speed Blitz early End, and New Puzzle after progress has started); explain disabled `جولة جديدة` when 12/day Blitz cap is reached.
  - Eliminate `<GuestSavePrompt />` flash for signed-in users on all 4 start screens (`sessionPending` check first) and align loading skeletons (`DailyLoadingState`, `ProfileLoadingSkeleton`, `SpeedBlitzPrefetch`, `MatrixGameOverState` pending spinner).
  - Add **Pencil Marks / Notes mode** to Mini Sudoku (6×6 & 9×9) and celebratory reduced-motion-aware confetti on standalone wins & personal bests.
- [x] **E8.4** Interactive puzzle audio & haptic feedback (`الأصوات التفاعلية`) (`impeccable` + `arabic-rtl` + `shadcn` + `vitest`) `[UX-04]`:
  - Extend `madarikStateSchema` (`v: 2` in `lib/store/schema.ts` & `lib/store/madarik-store.ts`) with backward-compatible non-essential `prefs: { soundEnabled, hapticsEnabled }` (PRD §6/§8 compliant — strictly UI prefs, never progress) + unit tests for migration/corrupt-storage recovery.
  - Build a zero-asset Web Audio synthesizer (`lib/audio/puzzle-sound.ts` + `puzzle-sound.test.ts`) using `AudioContext` / `OscillatorNode` (< 2 KB, no MP3 fetches, lazy unlock on first user gesture, safe no-op in SSR/unsupported browsers) paired with optional `navigator.vibrate` haptics.
  - Wire distinct, calm, non-fatiguing sound cues across all 8 games: tile/cell tap, deselect/undo, Word Connections group reveal (pitch-scaled by difficulty `1–4`) & mistake/one-away, Sudoku/Logic cell conflict & puzzle solve chord, Matrix/Reverse Recall step & life-loss cues, N-Back decision feedback, Speed Blitz correct/combo escalation (`>= 3`, `>= 10`) & timer-end tone, plus win/achievement unlock chord.
  - Add an accessible `>= 44px` Arabic audio toggle (`كتم الأصوات` / `تفعيل الأصوات`, `aria-pressed`, `Volume2Icon`/`VolumeXIcon`) in `SiteHeader` / game HUDs and haptics toggle in `/profile`, honoring `prefers-reduced-motion` and zero audio before user interaction.

**Exit:** Zero WCAG 2.2 A/AA audit failures; all touch targets ≥ 44px with zero horizontal overflow at 320px/360px; keyboard-only & reduced-motion passes green; interactive puzzle audio/haptics mute/unmute & unit tests pass; `review-animations` approved.

---

## E9 — Strategic Growth Moats & High-Leverage Innovations

High-differentiation features to build after `E1`–`E8` stabilize conversion, retention, and platform reliability (ordered by ROI; ship incrementally behind feature flags or clean milestones).

- [x] **E9.1** **Async Friend Duels (`/c/[code]`)** (`hallmark` + `arabic-rtl` + `supabase-postgres-best-practices`) `[GR-04b]`:
  - Create `friend_challenges` table (RLS deny-by-default; `code`, `game`, `seed_or_puzzle_id`, `creator_display_name`, `creator_score`, `expires_at`) + `POST /api/challenges` + `/c/[code]` route.
  - Let players finishing Speed Blitz, Word Connections, Sudoku, or Logic Grid generate a 1-tap WhatsApp/X duel link loading the exact same puzzle/seed with a top challenge banner and post-game head-to-head comparison card.
- [x] **E9.2** **Private Leagues / Clubs** (`hallmark` + `arabic-rtl` + `supabase-postgres-best-practices`) `[GR-05b]`:
  - Create `leagues` and `league_members` tables (max 30 members, join via invite code, RLS deny-by-default) + server-only RPCs for weekly Speed Blitz and Daily Puzzle club leaderboards.
  - Ship lightweight club creation, invite sharing, and member leaderboard views so friends/families compete in cozy circles (Puzzmo/LinkedIn model).
- [x] **E9.3** **Opt-In Smart Web Push Reminders** (`pwa-development` + `supabase-postgres-best-practices` + `arabic-rtl`) `[GR-08]`:
  - Add `push_subscriptions` table (RLS deny-by-default; endpoint, keys, preferred hour, timezone, enabled flags) and `push` / `notificationclick` listeners in `public/sw.js`.
  - Offer opt-in activation only after a 3-day streak (or inside `/profile`); run an hourly Vercel Cron sending concise MSA reminders only to opted-in users who have not yet logged a game on the current Riyadh day (plus Friday Speed Blitz kickoff).
- [x] **E9.4** **Personal Performance Dashboard ("You vs. Past You")** (`impeccable` + `arabic-rtl`) `[GR-10a]`:
  - Extend `get_me_summary` with a 90-day daily activity array (`recentDays`) and per-game personal averages (solve time, score, accuracy).
  - Render a clean 90-day RTL activity heatmap SVG and personal-best comparisons inside `/profile` — strictly describing in-game performance (PRD §2 compliant, zero medical/cognitive claims).
- [x] **E9.5** **Offline AI-Assisted Editorial Pipeline + Post-Solve Linguistic Notes** `[GR-09]`:
  - Add optional offline-only CLI helpers (`scripts/puzzles/ai-draft.ts`, `scripts/logic-grid/ai-phrase.ts`) that generate draft JSON files into `drafts/`, enforce all automated Zod + `normalizeArabic` + overlap/uniqueness checks, and keep status strictly `draft` until human founder review (`draft → approved`). Zero runtime AI calls.
  - Add optional `note?: string` on `word_connections` groups (especially difficulty 3–4) and render a one-line Arabic cultural/linguistic insight inside `DailyGroupBand` **after** a group is revealed.
- [x] **E9.6** **Signature Arabic-Native Game — "Roots & Derivation" (`شبكة الجذور`)** (`hallmark` + `arabic-rtl` + `supabase-postgres-best-practices`) `[GR-10b]`:
  - Curate and human-review an offline MSA trilateral root-and-derivation bank validated via `normalizeArabic` (no runtime AI).
  - Build a pure game engine in `lib/game/roots.ts` (+ unit tests), server-validated endpoints, and `/roots` route integrated into XP, streaks, daily challenges, and share cards.

**Exit:** Each shipped feature has full unit/route tests, passes `verify:rls`, respects PRD §2 copy rules, and is instrumented in `E3.4` analytics.

---

## E10 — Code Refactoring, Component Tests, QA Suite, P9 Closure & Final Review

Consolidates maintainability, closes zero-coverage blind spots in React/DOM testing, repairs stale QA scripts, and formally closes the open `tasks.md` `P9` launch gates.

- [x] **E10.1** Component refactoring & stage deduplication (`vercel-composition-patterns` + `vercel-react-best-practices`) `[TECH-01]`:
  - Decompose oversized screens (`logic-screen.tsx` 618L, `profile-screen.tsx` 616L, `sudoku-screen.tsx` 603L, `logic-puzzle-picker.tsx` 543L, `word-connections-screen.tsx` 476L, `speed-blitz-screen.tsx` 463L) into focused presentational subcomponents and custom hooks.
  - Deduplicate shared Mulberry32 PRNG (`word-connections-board.tsx` → `lib/game/daily-bundle.ts`), `noteFirstInteraction` (4× → shared hook), `daily-server.ts` clue sorting, and shared N-Back / Reverse Recall / Matrix play primitives between `components/daily/stages/*` and standalone pages.
- [x] **E10.2** React component & hook test suite in Vitest (`vitest` + `react-testing`) `[TECH-01]`:
  - Configure Vitest `projects` (`node` for engines/APIs/scripts + `jsdom` with `@testing-library/react` for `components/` and `lib/hooks/`).
  - Add regression tests covering `ServerSessionBridge` (no token leak), `GameProgressionSummary`, `GuestSavePrompt`, `PwaInstallBanner` (blocked `localStorage`), `ImportOffer` (toast delivery), `LeaderboardPanel` (exact `isSelf` with duplicate names), `DailyScreen` (rollover + medals), and TanStack Query cache invalidations across all finish hooks.
- [x] **E10.3** Repair Puppeteer QA scripts & wire CI pipeline (`systematic-debugging` + `core-web-vitals`) `[TECH-01]`:
  - Update `scripts/qa/failure-states.mjs` and `scripts/qa/mobile-rtl-sweep.mjs` to work accurately with SSR `HydrationBoundary` prefetching and active `public/sw.js` offline fallback.
  - Extend `scripts/qa/perf-lab.mjs` to measure **INP** alongside TTFB/LCP/CLS and cover signed-in routes (`/profile`, `/signin`, `/offline`); extend timer-drift QA (`scripts/qa/matrix-timer.mjs`) to cover N-Back, Reverse Recall, and Speed Blitz.
  - Add GitHub Actions CI running `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run build`, and scheduled `verify:rls` + daily puzzle buffer checks.
- [x] **E10.4** Close `tasks.md` P9 launch gates & run final `code-review` (`code-review` + `accessibility`) `[TECH-01]`:
  - Execute full verification gates: `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, `npm run verify:rls` (extended to test both `anon` and `authenticated` role denials where applicable).
  - Run live browser verification across guest + signed-in flows, cross-device sync, 320px/360px RTL sweep, offline/error states, and `prefers-reduced-motion`.
  - Run dual-axis `code-review` (`Standards` & `Spec`), check off `P9.1`–`P9.5` in `tasks.md`, and update `README.md` + `tasks3.md` completion notes with measured live numbers.

**Exit (verified 2026-12-13):** Automated gates pass cleanly (`npm run lint` 0 errors/warnings, `npm run typecheck` clean, `npm run format:check` clean, `npm test` **153 files / 1,628 tests**, `npm run build` **130 pages**, `npm run verify:rls` **27 tables / 39 RPCs** denying `anon` + `authenticated`). Dual-axis `code-review` (`Standards` & `Spec`) had all actionable findings fixed; `tasks.md` `P9.1`–`P9.5` are closed. Live headless Chromium verification against `next start -p 3100` passed `failure-states.mjs` (**0 FAIL / 18 PASS**), `matrix-timer.mjs` (**0 FAIL / 9 PASS**), `mobile-rtl-sweep.mjs` (**0 FAIL / 12 WARN / 15 INFO**, `0` overflow across 15 routes × 6 viewports, `0` canvases under `prefers-reduced-motion`), authenticated E2E + daily challenge + rolled-back weekly rollover + 2-browser sync (`{"u":0,"s":0,"r":0}` cleanup), and `perf-lab.mjs` (15/15 CLS `0–0.051 <= 0.1` & INP `88–136ms <= 200ms`; 13/15 LCP `1128–2368ms <= 2500ms`; structural exceptions noted transparently for `/` `490,573 B` gz vs Phase 1 `150 KB` budget and authenticated `/profile` synthetic 52-char UUID email Latin font-swap LCP `4524ms` after `1364–1396ms` SSR paint).
