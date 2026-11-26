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
