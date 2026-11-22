# Madarik — Tasks (MVP / Phase 1)

Order: M1 → M10. Phase 2–4 out of scope.
Rule: pure logic in `lib/game/` is written and tested before the UI that consumes it.

## Skills

**Project-authored** — `.opencode/skills/`, not managed by the skills CLI:

- `arabic-rtl` — auto-loaded. Load before any UI, style, or Arabic-copy change.
  RTL layout, bidi, typography, normalization, MSA copy, QA gate.

**CLI-managed** — `.agents/skills/`, pinned in `skills-lock.json`. Auto-loaded:

| Skill | Use it for |
|---|---|
| `shadcn` | every component/registry change (1.2, M6–M9) |
| `supabase-postgres-best-practices` | M4 schema, migrations, RLS |
| `vercel-react-best-practices` | 10.3 perf pass, data fetching, bundles |
| `vitest` | M2, 3.6, 4.8, 5.8 |
| `core-web-vitals` | 10.3 LCP/INP/CLS measurement |
| `find-skills` | only when looking for a new skill |
| `hallmark` | new surfaces only — 1.6 shell, M9 pages |
| `impeccable` | refining an existing surface — default for M6–M10 |
| `frontend-design` | aesthetic direction only (palette, type, layout) |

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

- `review-animations` — invoke before marking 6.4, 6.8, 7.3 done.

**Blocked** in `.opencode/opencode.json` (global skills irrelevant here):
`anatomy`, `frontend-slides`, `nevermind-slides`, `research-to-motion-slides`,
`reverse-engineer-anything`.

Adding or updating a CLI skill: `npx skills add <owner/repo> -s <skill> -y`,
then commit `skills-lock.json` in the same commit.

---

## M1 — Foundation

- [ ] 1.1 Init Next.js App Router + TypeScript (strict) + Tailwind; alias `@/`.
- [ ] 1.2 Add shadcn/ui, Radix primitives (dialog, toast), Lucide, Motion, canvas-confetti.
- [ ] 1.3 `next/font` IBM Plex Sans Arabic + system fallback; line-height ≥ 1.6; Western digits.
- [ ] 1.4 Root layout: `lang="ar" dir="rtl"`, Radix `DirectionProvider`, Arabic metadata/OG.
- [ ] 1.5 Design tokens: palette, 4 difficulty colors, radii, spacing; logical-utility convention.
- [ ] 1.6 App shell: header, footer with required disclaimer, safe-area, 320px+ container.
- [ ] 1.7 Zod-validated env config: Supabase URL/anon key/service role, site URL, **launch date**.
- [ ] 1.8 Tooling: ESLint, Prettier, `typecheck`, Vitest config, `test` script.

**Exit:** RTL shell clean at 360px; typecheck, lint, build, tests green.

## M2 — Core game logic

- [ ] 2.1 Zod schemas + types: puzzle, group, difficulty 1–4, daily payload.
- [ ] 2.2 Arabic normalization (tashkeel, أإآ→ا, ى→ي, ة→ه, trim) + tests.
- [ ] 2.3 `validatePuzzle`: 4×4, unique words, no normalized duplicates, no word in two groups + tests.
- [ ] 2.4 Riyadh date helpers: today, puzzle number from launch date, next midnight, `YYYY-MM-DD` + boundary tests (never visitor TZ).
- [ ] 2.5 Daily state machine: select ≤ 4, submit, correct reveal/remove, wrong mistake, one-away, 4-mistake loss, full reveal + tests.
- [ ] 2.6 Shuffle (seeded for tests) and deselect-all.
- [ ] 2.7 Emoji grid builder: row per guess, RLM prefix, `m:ss` time, share text + tests.
- [ ] 2.8 Streak updater (yesterday → +1, today → no change, else → 1) + best streak + tests.
- [ ] 2.9 Matrix logic: level → grid size/lit count, pattern generator, lives, progression, best level + tests.
- [ ] 2.10 Verify `lib/game/` has zero React/Next imports.

**Exit:** all pure functions covered; edge cases (boundary midnight, 3-of-4, 4th mistake) tested.

## M3 — State & persistence

- [ ] 3.1 Zustand store + versioned Zod schema (`v: 1`, anonId, streak, daily record, matrix).
- [ ] 3.2 Persist middleware on `madarik:v1`; parse-on-load, reset on corrupt/incompatible, migration hook.
- [ ] 3.3 `anonId` via `crypto.randomUUID()` once, UUID-validated on load.
- [ ] 3.4 Actions: start daily, record guess, finish daily, commit streak, record matrix play/best, reset.
- [ ] 3.5 Hydration guard (no SSR mismatch); write only on real change.
- [ ] 3.6 Tests: schema parse, corrupt data recovery, migration path.

**Exit:** in-progress game survives reload; broken storage resets without crashing.

## M4 — Backend & data

- [ ] 4.1 Supabase: `puzzles` + `events` tables, indexes (`publish_date` unique, `anon_id, created_at`).
- [ ] 4.2 RLS: no public select on either table; insert only via service role; verify with anon key.
- [ ] 4.3 Server-only clients (read route, service role for events); keys absent from client bundle.
- [ ] 4.4 `GET /api/daily`: resolve Riyadh date, fetch approved puzzle by `publish_date`, return `{ number, payload }`, never future, typed errors.
- [ ] 4.5 Cache headers until next Riyadh midnight; no-store on error.
- [ ] 4.6 `POST /api/events`: Zod discriminated union per event, reject unknown/malformed, service-role insert, 204.
- [ ] 4.7 IP rate limiting on `/api/events`; 429 response; document Vercel serverless limits.
- [ ] 4.8 Route tests with mocked Supabase: contract, validation, cache headers.

**Exit:** endpoints contract-tested; no public table access.

## M5 — Puzzle content pipeline

- [ ] 5.1 `scripts/puzzles/` scaffold + Claude API prompt template, batch of 10, strict JSON.
- [ ] 5.2 Generation CLI: count/difficulty args, dedupe against existing normalized words, writes `draft` files.
- [ ] 5.3 Validation CLI: Zod + automated checks, non-zero exit, readable report.
- [ ] 5.4 Import script: upsert as `draft` only; never auto-approve.
- [ ] 5.5 Publish script: sequential `publish_date` from launch date, approved only, guard duplicate/future dates.
- [ ] 5.6 Review workflow: status transitions + the 5-point checklist from PRD §6.
- [ ] 5.7 Generate and review ≥ 60 puzzles; schedule; confirm ≥ 14-day buffer.
- [ ] 5.8 Script tests: rejects wrong counts, duplicates, normalized collisions.

**Exit:** ≥ 60 approved puzzles seeded with dates; buffer ≥ 14 days.

## M6 — Daily Word Connections UI

- [ ] 6.1 `/daily` page shell with loading, error, empty, already-played states.
- [ ] 6.2 TanStack Query on `/api/daily`, keyed by Riyadh date; Arabic error + retry.
- [ ] 6.3 Tile grid: 16 tiles, logical order, 44px targets, keyboard, `aria-pressed`.
- [ ] 6.4 Selection via lib: max 4, deselect all, shuffle with Motion. **Skill:** `review-animations`.
- [ ] 6.5 Submit: correct group reveal + removal, mistake counter, one-away banner.
- [ ] 6.6 Result screen: win/loss + full reveal, time, mistakes, streak, share, countdown to next puzzle.
- [ ] 6.7 Restore in-progress state; enforce one attempt per day.
- [ ] 6.8 Confetti on win only, respects `prefers-reduced-motion`. **Skill:** `review-animations`.
- [ ] 6.9 Midnight rollover without reload → refresh prompt.
- [ ] 6.10 RTL QA: grid flow, motion direction, toasts.

**Exit:** full playable loop with every end state handled.

## M7 — Visual Matrix Memory

- [ ] 7.1 `/matrix` route + Arabic rules/start screen.
- [ ] 7.2 Grid renderer 3×3 → 6×6, responsive, index-based logic.
- [ ] 7.3 Reveal phase: 2s timer, then hide; cleanup on unmount. **Skill:** `review-animations`.
- [ ] 7.4 Input phase: tap toggles, submit at count, correct → next level, wrong → life lost + new pattern at same level.
- [ ] 7.5 Lives (3), level indicator, best level display.
- [ ] 7.6 Game over: level reached, best, replay; increment plays.
- [ ] 7.7 Persist best level + plays; reduced-motion alternative.
- [ ] 7.8 Accessibility: labels, keyboard play, no color-only cues.

**Exit:** playable at every grid size; best level survives reload.

## M8 — Share & streak

- [ ] 8.1 Share button using lib builder; Web Share API when available.
- [ ] 8.2 Fallback: clipboard copy + Arabic toast; handle copy failure.
- [ ] 8.3 RLM prefix + `<bdi>`/`dir="auto"`; verify output in WhatsApp, X, Telegram.
- [ ] 8.4 Commit streak on finish (win or loss), idempotent same day.
- [ ] 8.5 Streak UI on home and result: current, best, zero state.
- [ ] 8.6 Fire `share_clicked` on share intent.

**Exit:** share output matches PRD format; streak rules match spec.

## M9 — Pages & analytics

- [ ] 9.1 Home: hero, today's puzzle card (number, status), streak, matrix entry, CTA.
- [ ] 9.2 About: concept, verbatim disclaimer, local-only streak note, analytics disclosure.
- [ ] 9.3 Copy audit: no treat/cure/memory-boost/ADHD/"proven" claims; MSA only.
- [ ] 9.4 Analytics client: fire-and-forget, `anonId` only, silent failure, no PII.
- [ ] 9.5 Wire `first_visit` (once per anonId), `daily_started`, `daily_finished` (result, mistakes, time), `share_clicked`, `matrix_played` (level).
- [ ] 9.6 Shared event prop schemas (client + server) in one module.
- [ ] 9.7 D7 cohort SQL (exact and ±1 day windows); validate against seeded events.
- [ ] 9.8 Metadata, OG image, favicon, robots, sitemap.

**Exit:** events land in Supabase with valid props; D7 query returns expected counts.

## M10 — QA & launch

- [ ] 10.1 RTL QA at 360px on iOS Safari + Android Chrome: overflow, dialogs, toasts, share.
- [ ] 10.2 A11y pass: targets, focus, keyboard-only play, labels, contrast, reduced motion.
- [ ] 10.3 Perf pass: LCP < 2.5s on 4G, home JS < 150 KB gz, font loading, bundle analysis.
- [ ] 10.4 Failure-state QA: corrupt storage, offline, API error, missing/future puzzle, double submit.
- [ ] 10.5 Timer QA: background-tab throttling in matrix reveal.
- [ ] 10.6 Deploy to Vercel: env vars, preview + prod, domain, cache headers verified.
- [ ] 10.7 Launch checklist: 60 puzzles live, disclaimer present, analytics flowing, share tested on real devices.
- [ ] 10.8 Seed pilot in communities; monitor errors.
- [ ] 10.9 Week-4 metrics read + go/iterate/stop decision; write report.

**Exit:** QA checklist green; pilot live; week-4 report delivered.
