# Madarik (مدارك) — PRD

**Summary:** Madarik is a free Arabic web platform for daily mental challenges:
word-connection puzzles, visual memory, mini sudoku, logic grids, N-Back,
reverse sequence recall, and a 90-second speed blitz. Target user: someone who
feels scattered or forgetful and wants a short, fun daily habit. It is
entertainment, not therapy. Accounts (Better Auth) store every player's
progress, XP, rank, streak, achievements, and leaderboard entries in the
database; guests can play anything instantly but nothing is saved for them.

**Language & direction:** Arabic only (Modern Standard Arabic). **The entire UI
is RTL** (`lang="ar" dir="rtl"`). See §9.

## 1. Problem & User

- User: Arabic speaker, any age 16+, complains of poor focus/memory, wants
  something engaging, not a "course".
- Current alternatives: Wordle-style clones, translated Western brain apps,
  nothing Arabic-native with real progression.
- Need: 2–5 minute daily activity, instant start, shareable result,
  progression (XP, ranks, streaks, challenges, leaderboards) that creates a
  return habit and works across devices.
- Hypothesis: a shared daily Arabic puzzle + accounts-backed progression
  (streaks, XP, ranks, daily challenges, leaderboards) creates the return
  habit that anonymous local-only storage could not sustain.

## 2. Positioning & Claims (hard rules)

- Positioned as "fun daily mental challenge". Not a medical/therapeutic tool.
- Forbidden in all copy: treat/cure, improves memory, boosts concentration,
  ADHD, "scientifically proven" — and their Arabic equivalents.
- **Pinned platform description** (footer + About; the single shared constant):
  «مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير»
- **Pinned home hero sentence:**
  «تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى»
- **Retired strings — must never appear anywhere again** (code, docs, tests,
  skill files): «مدارك تحدٍّ ذهني ترفيهي وليس أداة علاجية أو طبية، ولا يَعِد
  بتحسين الذاكرة أو التركيز.» and every «بلا تسجيل» claim (accounts exist).
- Progress is shown only as in-game performance (streak, XP, rank, best level,
  solve time, score) — never as a benefit to the person.

## 3. Goals & Success Metrics

Phase 2 measures the accounts-backed loop.

| Metric | Target |
|---|---|
| D7 retention of signed-up players | ≥ 20% |
| Signed-up share of daily finishers | ≥ 40% |
| Daily challenge completion (started → credited) | ≥ 60% |
| Weekly leaderboard participation (≥ 1 blitz run/week per active user) | ≥ 30% |
| Share rate (finished → share click) | ≥ 10% |

Decision rule: below target on two or more metrics for two consecutive weeks →
iterate on the progression loop before adding content.

## 4. Scope (Phase 2 — current)

**In scope now:**
- Accounts & authentication via Better Auth (OAuth-only: Google and GitHub
  social providers when credentials exist; email + password disabled); guest
  play without saving.
- Database as the source of truth for all progress; localStorage reduced to
  the analytics anon ID + non-essential UI preferences.
- XP system, cognitive ranks, server streaks, adaptive difficulty, daily
  challenges, leaderboards, achievements.
- New games: Mini Sudoku (4×4 → 6×6 → 9×9), Logic Grid Puzzles, N-Back
  (2-Back → 3-Back), Reverse Sequence Recall, Weekend Speed Blitz (90s, combo,
  weekly DB leaderboard with automatic weekly reset and preserved personal
  bests).
- Home page: hero + Featured Challenges (`لغز اليوم` and Weekend Speed Blitz
  spotlight) → Profile/Streak strip → Brain Challenges (`تحديات الدماغ`: 6
  individual game cards starting with `الربط اللغوي`) → Leaderboards section
  (Weekend Speed Blitz weekly + cumulative XP).
- Copy revision per §2 (pinned description, retired disclaimer, no «بلا
  تسجيل»).
- Mobile PWA shell (`manifest`, Service Worker with `/offline` fallback and
  `NetworkOnly` APIs, mobile bottom navigation, and install prompt).

**Still excluded:** Cognitive Radar, hints/in-game currencies, badges beyond
the §5.10 achievement set, ads/subscriptions/payments, English UI, dialect
support, native app-store binaries, and offline gameplay persistence.

## 5. Functional Requirements

### 5.1 Daily Puzzle (`لغز اليوم` — `/daily`) & Word Connections (`الربط اللغوي` — `/word-connections`)
- **`لغز اليوم` (`daily_puzzle` — `/daily`):**
  - Shared 6-stage sequential daily gauntlet combining all 6 platform games
    (`word_connections`, `matrix`, `sudoku`, `logic_grid`, `n_back`,
    `reverse_recall`) in one deterministic daily order per Riyadh day, balanced
    across alternating difficulties (`2` easy, `2` medium, `2` hard: `easy`,
    `hard`, `medium`, `easy`, `hard`, `medium`).
  - Stage configurations:
    - `word_connections`: today's scheduled approved `puzzles` row
      (`usage = 'daily'`, `publish_date = today`), `maxMistakes` = `5` (easy) /
      `4` (medium) / `3` (hard).
    - `matrix`: `3×3` / `4` lit / `3` attempts (easy), `4×4` / `6` lit / `3`
      attempts (medium), `5×5` / `8` lit / `2` attempts (hard).
    - `sudoku`: `4×4` difficulty 1 (easy), `6×6` difficulty 1 (medium), `6×6`
      difficulty 3 (hard). Solution stays server-side (`POST /api/games/daily/verify`
      and `POST /api/games/daily/finish`).
    - `logic_grid`: `3×3` (easy/medium, partitioned by direct-clue count) or
      `4×4` (hard) from approved `logic_puzzles`. Solution stays server-side
      (`POST /api/games/daily/verify` and `POST /api/games/daily/finish`).
    - `n_back`: `2-Back` `12` steps / `3` targets / `70%` pass (easy), `2-Back`
      `16` steps / `4` targets / `75%` pass (medium), `3-Back` `18` steps / `4`
      targets / `75%` pass (hard).
    - `reverse_recall`: length `4` / `3` attempts (easy), length `5` / `3`
      attempts (medium), length `6` / `2` attempts (hard).
  - Puzzle day boundary: midnight Asia/Riyadh (UTC+3), same for all users.
    Puzzle number = days since launch date (`#N`).
  - One finished attempt per Riyadh day (`UNIQUE (user_id, platform_day) WHERE
    game = 'daily_puzzle'`). After finishing: result screen, spoiler-free
    share button, and countdown to next puzzle.
  - **Signed-in users:** stage-by-stage progress (`currentStageIndex`,
    `completedStages`) is synced server-side in `daily_drafts` and restored via
    `GET /api/games/daily/state`, never from `localStorage`. Final results
    (`outcome`, `stages_passed`, `total_mistakes`, `elapsed_ms`, `stages`) are
    persisted in `game_results` and delete the day's draft.
  - **Guests:** the attempt lives in memory only; reloading restarts it;
    nothing is persisted.
  - **Phase 3 target (`E5.1`, locked `E0.1`):** keep the 6-stage gauntlet as
    the single canonical `/daily` mode and replace the binary win/loss end
    state with tiered completion medals (`3–4/6` Bronze, `5/6` Silver, `6/6`
    Gold, `6/6` zero mistakes Flawless) plus confirmed stage skipping across all
    6 stages.
- **`الربط اللغوي` (`word_connections` — `/word-connections`):**
  - Standalone, always-available 16-word connections game drawing approved
    puzzles (`usage = 'bank'` or past daily puzzles with `usage = 'daily' AND
    publish_date < today`), never exposing today's or future scheduled daily
    puzzles; no daily attempt cap.
  - 16 shuffled word tiles, 4 hidden groups of 4. Groups have difficulty `1–4`
    (easy → expert), color-coded (`--d1..--d4`). Color is never the only cue:
    each difficulty also carries a distinct icon/shape.
  - Player selects 4 tiles → Submit. Correct: group reveals, tiles removed.
    Wrong: mistake `+1`. Max `4` mistakes; fail reveals all groups. If 3 of 4
    selected tiles belong to the same group, show «قريب جدًا» (one away).
  - Controls: Shuffle, Deselect all. Selected tiles cannot exceed 4.
  - **Signed-in users:** solved puzzle IDs are read from `game_results` to
    prefer unsolved bank puzzles before repeating; results award XP (§5.7) and
    count toward streaks (§5.4). **Guests:** play in memory only; nothing is
    persisted.

### 5.2 Visual Matrix Memory (practice)
- Start 3×3 grid, 3 tiles lit. Lit for 2s, then hidden. Player taps remembered
  tiles.
- Success: next level (+1 tile; grid grows 3×3 → 4×4 → 5×5 → 6×6 at levels
  4/9/14 — the pinned founder thresholds; max playable level `34` on 6×6).
  Wrong tap: lose 1 of 3 lives; level repeats with new pattern.
- Game over at 0 lives. Score = highest level reached. Patterns generated
  client-side, random, no content review needed.
- **Signed-in users:** best level and play count are stored server-side and
  count toward XP (§5.7), daily challenge (§5.9), and achievements (§5.10).
  **Guests:** shown in-session only.

### 5.3 Emoji Share
Generated client-side, no solution spoiled. Uses Web Share API; fallback: copy to
clipboard + Arabic toast. Prefix text with U+200F (RLM) so line order is
correct in mixed chat apps.

- **Daily Puzzle (`buildDailyShareText`):**
  ```
  ‏مدارك #12 — 5/6
  🟩 الربط اللغوي ✅
  🟥 سودوكو ❌
  ...
  ⏱ 4:18
  madarik.example
  ```
  Six stage rows showing difficulty square (`🟩` easy / `🟨` medium / `🟥` hard),
  Arabic game label, and pass/fail (`✅`/`❌`), followed by elapsed time `m:ss`
  and site URL.
- **Word Connections (`buildWordConnectionsShareText`):**
  ```
  ‏مدارك — الربط اللغوي
  🟨🟨🟩🟦
  🟨🟨🟨🟨
  🟩🟩🟩🟩
  🟦🟦🟦🟦
  🟪🟪🟪🟪
  ❌ 1 | ⏱ 2:14
  madarik.example
  ```
  One row per guess, each square matching the difficulty color of the picked
  tile (`🟨🟩🟦🟪`), followed by mistakes and `m:ss` time.
- *(Phase 3 `E3.3`: expand spoiler-free share builders to all 8 games, add
  RLM on every line, and attribute clean deep links.)*

### 5.4 Streak
- The canonical platform day is Asia/Riyadh (UTC+3, no DST) — the same day
  that rotates the daily puzzle and the daily challenge. A day counts toward
  the streak when at least one qualifying result is recorded that day:
  any finished game or session (`daily_puzzle` win **or loss**, standalone
  `word_connections` win **or loss**, `matrix` run, `sudoku` solve, `logic_grid`
  solve, `n_back` session, `reverse_recall` session, `speed_blitz` run).
- The streak is **recomputed from the results table on every submission**
  (consecutive Riyadh days ending today or yesterday). It can never
  double-count a day, never trusts client clocks, and self-heals if a
  submission fails.
- Stores current and best streak, plus milestone bonuses granted once each:
  3 days → +25 XP, 7 → +50, 14 → +100, 30 → +200 (§5.10).
- Displayed from the server on home, game pages, profile, and result screens.
- The user's stored timezone (§5.6) only localizes display copy such as the
  next-day countdown («بتوقيتك»); the canonical day never comes from the
  visitor's clock.

### 5.5 Anonymous Analytics
Events: `first_visit`, `daily_started`, `daily_finished` (result, mistakes,
time), `share_clicked`, `matrix_played` (level). Identified by random
`anon_id` (UUID in localStorage). No PII, no cookies beyond storage.
Disclose on About page. Accounts do not change the anonymous analytics model.

### 5.6 Accounts, Identity & Data Ownership
- Authentication: **Better Auth** on the project's own Postgres
  (`user`, `session`, `account`, `verification` tables). **OAuth-only** via
  Google and GitHub social providers, each configured only when both its client
  ID and secret exist in the environment (the app boots without them;
  `emailAndPassword` is disabled, with `accountLinking` enabled for trusted
  providers).
- **Guests can play every game instantly.** Nothing is recorded for a guest.
  Every save-relevant surface (result screens, home stats, leaderboard cards)
  shows a sign-in prompt: «سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة
  الصدارة.»
- Profiles: `profiles` row (`id text pk`, `display_name`, `timezone` defaulting
  to `Asia/Riyadh`) created/updated via `/complete-profile` (`POST /api/profile`)
  with a chosen MSA display name and Zod-validated IANA timezone; email stays
  in Better Auth's `user` table. The timezone is used only for local display; it
  never determines the platform day.
- **Database is the primary source of truth** for progress, achievements,
  scores, streaks, XP, ranks, and leaderboard entries.
- **localStorage may hold only:** the anonymous analytics `anonId`, and
  non-essential UI preferences. Schema key stays `madarik:v1` at version 2
  (`{ v: 2, anonId }` currently; `prefs` is additive when UI preferences such
  as `E8.4` sound/haptics land; §8). Streaks, daily progress, matrix bests,
  game scores, achievements, and account data must never be written to
  localStorage.
- **One-time import:** at first sign-in, when the server has no progress for
  the account and the device holds Phase 1 local data, offer to import it
  (best streak, matrix best level/plays, daily records ≤ 90 days recorded under
  `game = 'daily_connections'` with `xp_awarded = 0`). Zod validates
  everything; the import runs once per device (`madarik:v1:progress-import`
  marker) and never fabricates data.
- Sessions are httpOnly cookies; every user-data route verifies the session
  server-side before touching the database.

### 5.7 XP (Experience Points)
XP is computed **server-side only**, inside one atomic SQL function
(`record_game_result`, §7). The client never sends XP values.

| Event | XP |
|---|---|
| Daily puzzle (`daily_puzzle`, 6 stages) | `20 + 25 × stages_passed` (+`30` bonus if `stages_passed = 6`; range 20–200) |
| Word Connections (`word_connections`) win | `100 − 10 × mistakes` (floor 40) |
| Word Connections (`word_connections`) loss | `20` |
| Visual Matrix run | `10 × best level reached in the run` |
| Mini Sudoku solve | `40` (4×4) / `80` (6×6) / `150` (9×9) |
| Logic Grid solve | per-puzzle `xp_reward` (3×3 = 50, 4×4 = 90) |
| N-Back session | `min(150, 5 × correct responses) + 25` completion bonus (max 175) |
| Reverse Recall session | `10 × levels completed + 50` session bonus |
| Speed Blitz run | `round(score / 10) + 25` when `max_combo ≥ 10` *(Phase 3 `E5.2` target: `15 + round(score / 3)` + `25`)* |
| Daily challenge completion | `+50` |
| Streak milestones (3/7/14/30 days) | `+25 / +50 / +100 / +200`, once each |

- **Daily cap:** 1,000 XP per user per platform day. The cap is enforced in
  the same atomic function; results always record what was actually awarded
  (`xp_awarded`).
- XP feeds the rank ladder (§5.8) and is shown on the profile and result
  screens as «نقاط الخبرة».

### 5.8 Ranks (cognitive ranks)
A pure ladder over total XP — no multipliers, no seasonality.

| Rank | Name (UI) | Threshold (total XP) |
|---|---|---|
| 1 | مبتدئ | 0 |
| 2 | متدرّب | 300 |
| 3 | ناشط | 800 |
| 4 | متنبّه | 1,500 |
| 5 | فطِن | 2,500 |
| 6 | بارع | 4,000 |
| 7 | ماهر | 6,000 |
| 8 | محترف | 9,000 |
| 9 | خبير | 13,000 |
| 10 | أسطورة | 18,000 |

- Rank is a pure function of total XP; thresholds live in one tested module.
- The profile and header show the current rank and progress to the next
  («<bdi>1,240</bdi> / <bdi>1,500</bdi> نقطة حتى رتبة متنبّه»).

### 5.9 Daily Challenges
- One deterministic challenge per platform day (Asia/Riyadh), rotating by
  Riyadh weekday across the games:

| Riyadh weekday | Challenge target |
|---|---|
| Sunday | Mini Sudoku — solve one puzzle (any unlocked size) |
| Monday | N-Back — one session with accuracy ≥ 80% |
| Tuesday | Visual Matrix — reach level 3+ in one run |
| Wednesday | Reverse Recall — complete a length-5 sequence |
| Thursday | Logic Grid — solve one approved puzzle |
| Friday | Speed Blitz — score ≥ 30 points in one run |
| Saturday | Daily Puzzle (`daily_puzzle`) — finish today's 6-stage daily puzzle (win or loss) |

- Completion is **detected server-side automatically** when a qualifying game
  result lands on that day. There is no separate "claim" step.
- `UNIQUE (user_id, challenge_date)` makes a second credit for the same day
  impossible at the database level.
- Completing a challenge awards +50 XP and counts toward the streak (§5.4).
- The rotation resolver is a pure function of the Riyadh date, unit-tested
  across month/year/leap boundaries; the UI shows today's challenge and its
  state (pending/done) from the server.

### 5.10 Achievements
Initial set, unlocked server-side exactly once, shown on the profile:

| Achievement | Unlock condition |
|---|---|
| البداية | First recorded result of any game |
| سلسلة 3 | Streak reaches 3 days |
| سلسلة 7 | Streak reaches 7 days |
| سلسلة 30 | Streak reaches 30 days |
| ذاكرة حادة | Matrix best level ≥ 5 |
| حلّي متكامل | Daily puzzle (`daily_puzzle`) finished with all 6 stages passed and 0 mistakes |
| سودوكو 6×6 | First 6×6 solve |
| سودوكو 9×9 | First 9×9 solve |
| منطقي بارع | First 4-category logic solve |
| كومبو 10 | Max combo ≥ 10 in one blitz run |
| ثلاثي الأبعاد | 3-Back session with accuracy ≥ 80% |

Unlocks are evaluated inside the same atomic result function; `user_achievements`
guarantees one row per achievement per user.

### 5.11 Leaderboards & fairness (Speed Blitz Weekly & XP)
- Leaderboards are strictly limited to database-backed global boards — no
  per-game leaderboards on Matrix, Sudoku, Logic Grid, N-Back, Reverse Sequence
  Recall, or Word Connections:
  - **Weekend Speed Blitz (`speed_blitz`):** weekly window (Sunday 00:00 →
    Saturday 24:00 `Asia/Riyadh`, keyed by `week_start`), top 20 players by
    best closed-run `score` in the current week, ties broken by earliest
    `closed_at ASC`.
  - **XP (`xp`):** cumulative `user_stats.total_xp` (> 0) top 20 players, ties
    broken by earliest `updated_at ASC` (`xp_updated_at ASC` in `E1.6`).
- **All leaderboard data comes from the database.** No hardcoded, mock, or
  static entries anywhere — ever.
- **Fairness & trust model (`E1.7` / `E5.4`, locked `E0.1`):** adaptive
  difficulty only changes what a user faces in their own flow. To keep all 8
  games eligible for XP leaderboards without script-farming exploits, Phase 3
  (`E1.7`) adds signed server session tokens with minimum plausible durations
  and per-user throttles across client-scored games (`matrix`, `n_back`,
  `reverse_recall`, `word_connections`, and daily stages), and `E5.4` adds a
  **Weekly XP** board (Sunday 00:00 → Saturday 24:00 `Asia/Riyadh`) alongside
  Cumulative XP plus `GET /api/leaderboards/me` for collision-free self-row
  highlighting and personal rank below Top 20.
- **Weekly reset (Speed Blitz & Weekly XP):** the weekly window is Sunday 00:00
  → Saturday 24:00 Asia/Riyadh, so the week ends with the Fri–Sat weekend. Each
  blitz run carries `week_start` (the Riyadh Sunday date); the current
  leaderboard queries the current `week_start`, which makes the reset automatic
  — no scheduled job deletes anything, and past weeks remain queryable history.
  Personal best scores are preserved forever in `game_progress`.
- Leaderboards show the top 20 with display names only (`userId` never exposed
  in public responses); ties break to the earliest score time. Guests see the
  board with a sign-in prompt; they never appear on it.

### 5.12 Mini Sudoku
- Grids: 4×4 (2×2 boxes) → 6×6 (2×3 boxes) → 9×9 (3×3 boxes). Classic
  rectangular regions only.
- **Unlock progression (server-enforced):** 6×6 opens after 3 completed 4×4
  solves; 9×9 after 3 completed 6×6. Requesting a locked size returns
  `ADAPTIVE_LOCKED`; the UI shows locked sizes as clearly marked, with the
  remaining-solves count.
- **On-demand server generation (sole runtime-generation exception):**
  puzzles are generated dynamically on the server (`countSolutions(givens,
  size, 2) === 1`) rather than drawn from a DB bank, producing an infinite
  stream of unique puzzles with zero writes or reads to `sudoku_puzzles` and no
  exhausted-pool repeats (`repeat: false` always).
- **Hidden solution & signed challenge token:** the solution never leaves the
  server. `GET /api/games/sudoku/next` issues `{ puzzle: { challenge_token,
  size, payload: { givens } }, repeat: false, unlocks }`, where
  `challenge_token` is HMAC-SHA256 signed (`BETTER_AUTH_SECRET` currently;
  split to `MADARIK_GAME_SIGNING_SECRET` in `E1.5`, 24-hour validity, verified
  via `timingSafeEqual`) carrying `{ v, nonce, userId, size, solutionHash,
  issuedAtMs }` and `solutionHash = sha256(canonicalJson(solution))`.
- **Guest & signed-in isolation:** guests play 4×4 instantly under IP rate
  limiting with zero Supabase queries or writes; signed-in players check size
  unlocks via `game_results` only.
- **Fixed vs editable cells:** givens are visually distinct from editable
  cells by weight/background — never color alone (a bold pre-filled glyph on
  the card background vs a lighter editable cell; distinct `aria-label`s).
- Sudoku rules are enforced live on the client (duplicates in a row, column,
  or region highlighted as they are typed), and `POST /api/games/sudoku/submit`
  verifies the `challenge_token` (signature, expiry, `userId`, `size`) and
  matches the submitted solution hash against `solutionHash`
  (`SOLUTION_MISMATCH` otherwise) before recording `{ challenge_nonce }` via
  `record_game_result`. Duplicate submissions of the same challenge are
  rejected with `SUDOKU_ALREADY_SUBMITTED`.
- Winning posts a result (§5.7 XP, §5.9 challenge, §5.10 achievements).

### 5.13 Logic Grid Puzzles
- Bank payload: unique Arabic title, 3–4 categories (people, cities, colors,
  hobbies, pets…), 3–4 items per category, MSA clue list, and a unique
  solution mapping. Sizes: 3×3 (three categories, three items) and
  4-category/4-item. Target approved bank: 60–100+ puzzles (30–50 per size).
- **Searchable, filterable catalog & lightweight fetch:**
  `GET /api/games/logic/next` returns lightweight catalog entries
  (`{ id, size, title, solved }`) and the full `payload` for the single
  selected puzzle only — never transferring full JSONB payloads for the
  entire bank per request. The puzzle picker supports Arabic-normalized title
  search (`normalizeArabic`), unsolved/all filtering for signed-in players,
  and solved progress tracking.
- **Interactive solving tables:** for every category pair, an N×N association
  grid where each cell cycles unknown → yes → no. All selections stay
  editable until submit.
- Live clue-violation hints (client-side) highlight selections that
  contradict a clue, but the **server accepts a submission only when the
  mapping satisfies every clue and matches the stored unique solution**
  (equality to the unique model is the acceptance criterion — the bank's
  constraint-checker proves that the stored solution is the only model
  satisfying all clues).
- Clues are written in MSA via offline hybrid authoring without any AI API and
  reviewed by a human (§6); solutions never ship to the client.

### 5.14 N-Back
- A session shows a fixed sequence of 24 Arabic letters/shapes, one at a time
  (~2s per step); each step asks «هل تطابق الحرف الحالي الحرف قبل
  <bdi>N</bdi> خطوات؟» with match/no-match controls (buttons + keyboard).
- Sequence generation is client-side and seeded (the matrix precedent);
  ~25–30% of steps are targets. Scoring: accuracy = (hits + correct
  rejections) / decisions.
- **Progression:** sessions start at 2-Back. Three sessions at ≥ 80% accuracy
  promote the player to 3-Back (server-enforced; the player may always play
  the lower level). 3-Back is the ceiling in this phase.
- The session result (`level`, `correct`, `decisions`) posts server-side
  (computed `accuracy = round(correct * 100 / decisions, 2)`) and feeds XP
  (§5.7), the daily challenge (§5.9), and achievements (§5.10).

### 5.15 Reverse Sequence Recall
- The game shows a sequence of digits (length starts at 3), then hides it
  after a display window (600 ms per digit, minimum 1.5 s), then requires
  reproducing it **in reverse order** via a numeric keypad.
- Correct reversal: +1 length (cap 9). Wrong reversal: lose 1 of 3 lives and
  repeat the same length with a new sequence. 0 lives ends the session.
- Score = the highest length completed in the session (`best_length =
  levels_completed + 3`); result posts server-side and feeds XP (§5.7) and the
  daily challenge (§5.9).

### 5.16 Weekend Speed Blitz
- Always available (the name marks it as the weekend-centered weekly event;
  the weekly window closes at the end of the Fri–Sat weekend).
- **Fixed duration: 90 seconds** (plus 5 s close grace window). A continuous
  stream of mental questions (arithmetic, number sequences, odd-one-out, small
  patterns) drawn from a large approved DB question bank (target ≥ 3,000
  approved questions: ≥ 1,000 per tier across the four types); one question on
  screen at a time, no per-question timer.
- **Bounded server-issued questions:** starting a signed-in run via
  `start_blitz_run` RPC (or a stateless guest run via `POST /api/games/speed-blitz/guest/start`)
  draws a bounded random sample via Postgres `draw_blitz_questions` RPC using
  per-tier `LIMIT` (at most 160 rows per run: 60 tier-1 / 40 tier-2 / 60 tier-3)
  over the serving index, stripping internal metadata and returning
  `(id, tier, payload)` without answers and recording the issued question IDs
  on signed-in `blitz_runs` rows (or HMAC-signed stateless `guest_token`s with
  zero DB writes for guests).
- **Real-time score updates:** the client posts each answer as it happens;
  the server validates it (issued ID, within the 90 s window + 5 s close
  grace), computes correctness, points, and the combo, and acks instantly.
  The UI reconciles an optimistic display with each ack.
- **Combo:** consecutive correct answers; every correct answer after the 3rd
  consecutive earns +1 bonus point (max combo tracked). Question difficulty
  tier follows the live combo (tier 1 for 0–2, tier 2 for 3–5, tier 3 for 6+;
  misses reset combo to 0 and tier to 1).
- Points per question by tier: 2 / 3 / 5 (tier 1/2/3). Max score is bounded
  by the tier ladder and the run cap (12 runs/day per user, server-enforced).
- **Rewards:** XP = `round(score / 10) + 25` when `max_combo ≥ 10` (§5.7),
  daily challenge credit on Fridays (§5.9), and the «كومبو 10» achievement
  (§5.10).
- **Personal high score:** best score ever, stored in `game_progress`,
  preserved across weekly resets.
- **Genuine weekly leaderboard:** DB-computed over the current `week_start`
  (§5.11). No client-trusted scores: the score on the board is the server's
  recomputation from validated answers only.

### 5.17 Home & Brain Challenge area
- **Order of the home page (`app/page.tsx`):**
  1. **Hero:** brand mark + `مدارك` + pinned §2 sentence.
  2. **Featured Challenges (`التحديات المميّزة`):** two-column grid featuring
     **`لغز اليوم`** (`TodayPuzzleCard` → `/daily`) and **`التحدّي السريع`**
     spotlight (`SpeedBlitzSpotlightCard` → `/speed-blitz`, accent-forward card
     with `90 ثانية` badge), preceded by `ImportOffer` when eligible.
  3. **Account / Profile / Streak strip (`ProfileStreakStrip`):** display name,
     rank badge, XP progress toward next rank, current/best streak, and today's
     daily challenge state from `/api/me`; guests see the pinned §5.6 sign-in
     prompt.
  4. **Brain Challenges directory (`تحديات الدماغ`):** 6 individual game cards
     starting with **`الربط اللغوي`** (`/word-connections`), **`ذاكرة المصفوفة`**
     (`/matrix`), **`سودوكو الصغير`** (`/sudoku`), **`الألغاز المنطقية`**
     (`/logic-grid`), **`N-Back`** (`/n-back`), and **`الاستدعاء العكسي`**
     (`/reverse-recall`). *(The `DifficultyLegend` sits in this header today
     and moves to `/word-connections` in `E2.4`.)*
  5. **Leaderboard section (`HomeLeaderboardSection`):** strictly two DB-backed
     boards — **Weekend Speed Blitz** (`التحدّي السريع`, weekly) and **XP**
     (`نقاط الخبرة`, cumulative `total_xp` top 20; plus Weekly XP in `E5.4`).
- Note: in `E3.1`, `PwaInstallBanner` moves out of the first-visit above-the-fold
  slot and appears only after completing ≥ 1 game or revisiting.

### 5.18 Pinned copy
- Home hero: «تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى»
- Description (footer, About, base metadata): «مدارك منصّة عربية مجانية
  للتحدّي الذهني اليومي القصير»
- Retired everywhere: the §2 disclaimer sentence and every «بلا تسجيل» claim
  (metadata descriptions, About body). About's data section describes
  accounts, database sync, and privacy instead of device-local storage.

## 6. Content Pipeline

- **Word Connections & Daily Connections (`word_connections` / `daily_connections`) — curated offline bank (no AI API):**
  never generated during gameplay and uses no AI API. Puzzles are assembled
  offline from the curated MSA group bank (`scripts/puzzles/bank.ts`) or
  authored manually via `puzzles:new`, validated with Zod + `normalizeArabic`,
  approved via founder review with the 5-point checklist (`approved` only),
  and partitioned between `usage = 'bank'` (standalone `/word-connections`)
  and deterministic `publish_date` scheduling (`usage = 'daily'`, ≥ 60 launch
  stock, ≥ 14-day buffer).
- **Mini Sudoku (`sudoku`) — sole runtime-generation exception:** because
  Sudoku puzzles are numeric-only (requiring no Arabic linguistic review) and
  uniqueness is mathematically proven by backtracking (`countSolutions === 1`),
  live gameplay generates unique puzzles on demand on the server via the pure
  generator (`lib/game/sudoku-generator.ts`) rather than serving from a static
  DB table (`repeat: false`, zero `sudoku_puzzles` growth). Offline
  `scripts/sudoku/` tools share the same solver and clue-count windows for
  diagnostics and legacy bank support.
- **Logic Grid bank (`logic_grid`) — offline hybrid authoring (no AI API):**
  never generated during gameplay. Authoring runs offline in two stages: (1) a
  deterministic skeleton generator produces non-duplicate solution grids and
  minimal, non-redundant `relations` (`is`, `isNot`, `together`, `apart`)
  proven unique by exhaustive enumeration (`countSolutions === 1`), plus
  human-readable relation descriptions; (2) MSA titles, categories, items,
  and clues are authored offline without any AI API. Automated validation
  enforces unique normalized titles (`normalizeArabic`), clue-text ↔ relation
  term matching (`normalizeArabic`), Western digits, absence of English or
  excessive tashkeel, solution satisfaction, and `countSolutions === 1`. Items
  import as `draft` and require human review (`draft → approved`).
- **Speed Blitz question bank (`speed_blitz`) — large offline-curated bank:**
  never generated during gameplay. Expanded deterministic offline word pools
  (36+ non-overlapping `odd_one_out` MSA categories, 60+ `pattern` cycles) and
  calibrated arithmetic/sequence rules feed offline draft generation. Automated
  validation proves Zod conformance, distinct options, Western digits,
  independent `recomputeAnswer` equality, and `blitzTierMatchesDifficulty`
  tier matching. After reviewing word pools, pattern cycles, and batch
  summaries/samples, the founder may approve individually or in verified
  batches (`--approve-batch`) with explicit confirmation flags while the CLI
  re-verifies `recomputeAnswer` and `blitzTierMatchesDifficulty` on every row
  before `draft → approved`.

Expanded bank targets (superseding the initial Phase 2 floor): ≥ 60–100
approved logic puzzles (30–50 per size 3×3 and 4×4) and ≥ 3,000 approved blitz
questions (≥ 1,000 per tier / 250 per type per tier). Validation scripts exit
non-zero on any unprovable item; nothing unreviewed is ever published for `puzzles`
(`usage = 'daily' | 'bank'`, `type = 'word_connections'`), `logic_grid`, or
`speed_blitz`.

## 7. Data Model (Supabase, Postgres)

All **23** public tables have `RLS enabled` and **no public policies**
(deny-by-default; `anon` and `authenticated` privileges revoked; access only
through Next.js server routes via the service-role client or Better Auth's
privileged Postgres pooler connection):

- **Content & anonymous analytics tables:**
  - **`puzzles`** — `id uuid pk`, `type text`, `payload jsonb`, `status
    ('draft'|'approved')`, `usage ('daily'|'bank')`, `publish_date date` (unique
    index when non-null), `created_at timestamptz`; indexed on
    `(type, status, usage, publish_date)`.
  - **`events`** — `id bigint identity pk`, `anon_id uuid`, `event text`,
    `props jsonb`, `puzzle_date date`, `created_at timestamptz`; indexed on
    `(anon_id, created_at)`.
- **Better Auth tables** (CLI-generated camelCase columns, reviewed):
  - **`user`** — `id text pk`, `name text`, `email text unique`, `emailVerified
    boolean`, `image text`, `createdAt timestamptz`, `updatedAt timestamptz`.
  - **`session`** — `id text pk`, `expiresAt timestamptz`, `token text unique`,
    `createdAt timestamptz`, `updatedAt timestamptz`, `ipAddress text`,
    `userAgent text`, `userId text fk -> user.id on delete cascade`.
  - **`account`** — `id text pk`, `accountId text`, `providerId text`, `userId
    text fk -> user.id on delete cascade`, OAuth token fields, `password text`,
    `createdAt`, `updatedAt`.
  - **`verification`** — `id text pk`, `identifier text`, `value text`,
    `expiresAt timestamptz`, `createdAt`, `updatedAt`.
  - **`rateLimit`** — `id text pk`, `key text unique`, `count integer`,
    `lastRequest bigint` (DB-backed Better Auth rate limiting across
    serverless instances).
- **User & progression tables:**
  - **`profiles`** — `id text pk fk -> user.id on delete cascade` (text to
    match Better Auth's `user.id`), `display_name text`, `timezone text` (IANA,
    default `Asia/Riyadh`), `created_at timestamptz`, `updated_at timestamptz`.
  - **`user_stats`** — `user_id text pk fk -> user.id on delete cascade`,
    `total_xp integer`, `xp_day date`, `xp_today integer`, `current_streak
    integer`, `best_streak integer`, `streak_last_day date`, `updated_at
    timestamptz`. Partial leaderboard index `(total_xp desc, updated_at asc)
    where total_xp > 0`.
  - **`game_progress`** — `pk (user_id text fk -> user.id on delete cascade,
    game text)`; `best_level integer`, `best_score integer`, `best_length
    integer`, `solves integer`, `plays integer`, `unlocked jsonb` (sudoku
    sizes, n-back level), `updated_at timestamptz`.
  - **`game_results`** — `id bigint identity pk`, `user_id text fk -> user.id
    on delete cascade`, `game text`, `platform_day date`, `mode text` (e.g.,
    sudoku size, logic size, n-back level), `score integer`, `payload jsonb`
    (Zod-validated server-side), `xp_awarded integer`, `created_at timestamptz`.
    Indexes on `(user_id, platform_day)`, `(game, platform_day)`,
    `(user_id, mode) where game = 'sudoku'`, `(user_id) where game = 'n_back'
    and mode = '2'`, `(user_id, (payload ->> 'puzzle_id'))` for `logic_grid`
    and `word_connections`, plus partial unique indexes on
    `(user_id, platform_day) where game = 'daily_connections'`,
    `(user_id, platform_day) where game = 'daily_puzzle'`, and
    `(user_id, (payload ->> 'challenge_nonce')) where game = 'sudoku' and
    payload ? 'challenge_nonce'`.
  - **`daily_drafts`** — `user_id text pk fk -> user.id on delete cascade`,
    `platform_day date`, `draft jsonb` (in-progress 6-stage attempt synced
    server-side), `updated_at timestamptz`; indexed on `(platform_day)`.
  - **`daily_challenge_completions`** — `pk (user_id text fk -> user.id on
    delete cascade, challenge_date date)`, `bonus_xp integer`, `completed_at
    timestamptz`.
  - **`user_milestones`** — `pk (user_id text fk -> user.id on delete cascade,
    milestone text)`, `xp_awarded integer`, `awarded_at timestamptz`.
  - **`achievements`** — `key text pk`, `title text`, `description text`
    (11 seeded rows); **`user_achievements`** — `pk (user_id text fk -> user.id
    on delete cascade, achievement_key text fk -> achievements.key)`,
    `unlocked_at timestamptz`.
- **Game content & Blitz run tables:**
  - **`sudoku_puzzles`** — `id bigint/serial pk`, `size (4|6|9)`, `payload
    jsonb` (givens), `solution jsonb`, `status ('draft'|'approved')`,
    `created_at timestamptz`. Retained in schema for legacy compatibility;
    active gameplay writes and reads zero rows from this table.
  - **`logic_puzzles`** — `id bigint/serial pk`, `size smallint`, `payload
    jsonb` (title, categories, items, clues), `solution jsonb`, `xp_reward
    integer`, `status ('draft'|'approved')`, `created_at timestamptz`.
  - **`blitz_questions`** — `id bigint identity pk`, `type text`, `tier
    smallint (1|2|3)`, `payload jsonb` (prompt, options, authoring metadata),
    `answer text`, `status ('draft'|'approved')`, `created_at timestamptz`;
    indexed on `(tier, status)` (`blitz_questions_serving_idx`) and covering
    index `blitz_questions_approved_covering_idx (tier) include (id, payload)
    where status = 'approved'`.
  - **`blitz_runs`** — `id uuid pk`, `user_id text not null fk -> user.id on
    delete cascade`, `week_start date`, `question_ids bigint[]`, `answered_ids
    bigint[]`, `started_at timestamptz`, `closed_at timestamptz`, `score
    integer`, `max_combo integer`, `correct integer`, `wrong integer`, `combo
    integer`, `status ('open'|'closed')`.
  - **`daily_bundles`** — `platform_day date pk`, `logic_puzzle_id bigint fk ->
    logic_puzzles.id on delete restrict`, `created_at timestamptz`. Pins each
    Riyadh day's selected Logic Grid puzzle so mid-day approvals never cause
    `SOLUTION_MISMATCH`.
  - **`api_rate_limits`** — `rate_key text pk`, `window_start_ms bigint`,
    `request_count integer`, `expires_at timestamptz` (indexed on `expires_at`).
    Atomic Postgres fixed-window fallback when Upstash Redis is absent.
  - **`consumed_session_nonces`** — `nonce text pk`, `user_id text fk -> user.id
    on delete cascade`, `game text`, `consumed_at timestamptz`, `expires_at
    timestamptz` (indexed on `expires_at`). Tracks server-issued game session
    tokens to block replay across finish routes.

Integrity rules & server-only RPCs:
- `UNIQUE (user_id, platform_day)` on `daily_puzzle` (and legacy
  `daily_connections`) result rows, `UNIQUE (user_id, challenge_date)` on
  daily challenge completions, and the partial unique index on
  `(user_id, (payload ->> 'challenge_nonce'))` for generated Sudoku challenges
  prevent double-counting at the schema level.
- All **19** server-only RPCs (`SECURITY DEFINER`, `set search_path = ''`,
  `EXECUTE` revoked from `public`/`anon`/`authenticated` and granted to
  `service_role` only, verified by `npm run verify:rls`):
  - Progression, write & security RPCs: `record_game_result`, `record_blitz_answer`,
    `close_blitz_run`, `start_blitz_run`, `import_local_progress`,
    `check_rate_limit`, `claim_session_nonce`, `release_session_nonce`.
  - Read & serving RPCs: `get_leaderboard`, `draw_blitz_questions`,
    `get_logic_catalog`, `get_me_summary`, `get_word_connections_next`,
    `get_sudoku_solves`, `get_daily_state`, `get_blitz_state`,
    `get_daily_logic_candidates`, `get_or_pin_daily_logic`, `get_nback_state`.

## 8. Technical Architecture

- Next.js App Router + TypeScript; Tailwind; shadcn/ui; Lucide; Motion;
  canvas-confetti (win only, reduced motion respected); `next-themes` (dark
  mode `[data-scheme="dark"]` wired in `E2.1` per locked `E0.1`). Read
  `node_modules/next/dist/docs/` before writing code (AGENTS.md note).
- **Auth:** Better Auth (`better-auth` + `kysely` + `pg`) connected to the
  same Postgres via `AUTH_DATABASE_URL` (the Supabase connection pooler; note
  transaction-mode pooling disables prepared statements — use the session
  pooler or disable prepared statements in the pg options). Server instance
  in `lib/auth.ts` (server-only; OAuth-only Google + GitHub, `emailAndPassword`
  disabled), client in `lib/auth-client.ts`, catch-all route handler at
  `app/api/auth/[...all]/route.ts`.
- **State:** TanStack Query for all server data (`/api/daily`, `/api/me`,
  leaderboards, game state/payloads). Zustand with `persist` remains only for
  the anonymous analytics `anonId` and non-essential UI preferences — version
  2, Zod-validated, corrupt-safe:

```ts
{
  v: 2,
  anonId: string,
  // `prefs` is additive when non-essential UI settings land (e.g. E8.4 sound/haptics).
}
```

  No progress, streak, score, achievement, or account data is ever persisted
  locally.
- **Backend:** Next.js route handlers are the only boundary. Supabase
  server-side clients only; service-role key never reaches the browser;
  every input and output is Zod-validated; session is verified server-side
  on every user-data route; all progression writes go through the atomic
  `record_game_result` rpc.
- **Hosting:** Vercel. The daily puzzle response stays cached until the next
  Asia/Riyadh midnight.
- **Tests (vitest):** pure game logic in `/lib` — group validation, one-away,
  emoji grid, streak recompute, Riyadh date helpers, matrix progression,
  Arabic normalization, XP/rank/daily-challenge/adaptive rules, blitz
  score/combo/tier, daily bundle stage scheduling, sudoku generator/uniqueness
  and challenge-token verification, sudoku and logic-grid validation; route
  tests with mocked Supabase/auth; the RLS verification script extended to all
  23 tables and all 19 server-only RPCs.

Complete endpoint inventory (**28** Next.js Route Handlers):

- **Core, Auth & Profile (8):**
  - `GET, POST /api/auth/[...all]` — Better Auth catch-all (OAuth Google/GitHub, session cookies, DB-backed rate limiting).
  - `GET /api/daily` — Today's 6-stage daily bundle `{ number, date, stages }` (never future puzzles; cached until next Riyadh midnight; Sudoku/Logic solutions omitted).
  - `POST /api/events` — Anonymous analytics ingestion (`first_visit`, `daily_started`, `daily_finished`, `share_clicked`, `matrix_played`), IP rate-limited.
  - `GET /api/me` — Session-guarded user summary (`profile`, `xp`, `rank`, `streak`, `progress`, `achievements`, `dailyChallenge`) via `get_me_summary`.
  - `POST /api/profile` — Session-guarded MSA `displayName` and optional IANA `timezone` upsert to `profiles`.
  - `POST /api/import` — Session-guarded, rate-limited one-time Phase 1 local progress import via `import_local_progress`.
  - `POST /api/games/session/start` — Session-guarded, rate-limited HMAC-SHA256 game session token issuer for `matrix`, `n_back`, and `reverse_recall`.
  - `GET /api/leaderboards?game=&category=` — Public DB-backed top-20 boards (`speed_blitz` weekly, `xp` cumulative) via `get_leaderboard` (`userId` stripped).
- **Daily Puzzle (`/daily`, 4):**
  - `GET /api/games/daily/state` — Session-guarded today's `daily_puzzle` result + `daily_drafts` state via `get_daily_state`.
  - `POST /api/games/daily/draft` — Session-guarded, rate-limited stage-by-stage draft sync to `daily_drafts`.
  - `POST /api/games/daily/verify` — Rate-limited server verification for daily `sudoku` and `logic_grid` stages (guest + signed-in) without leaking solutions.
  - `POST /api/games/daily/finish` — Session-guarded final 6-stage bundle submission (re-verifies `sudoku`/`logic_grid` proofs, writes `daily_puzzle` via `record_game_result`, deletes draft).
- **Word Connections (`/word-connections`, 2):**
  - `GET /api/games/word-connections/next?exclude=` — Serves an approved `bank` or past-`daily` puzzle (`publish_date < today`) via `get_word_connections_next` / server cache; IP rate-limited for guests.
  - `POST /api/games/word-connections/finish` — Session-guarded standalone result submission via `record_game_result`.
- **Visual Matrix Memory (`/matrix`, 1):**
  - `POST /api/games/matrix/finish` — Session-guarded run finish (`best_level`) via `record_game_result`.
- **Mini Sudoku (`/sudoku`, 2):**
  - `GET /api/games/sudoku/next?size=4|6|9` — Generates unique puzzle on demand with signed `challenge_token` and unlock summary (`get_sudoku_solves` for signed-in; IP rate-limited with zero DB queries for guests).
  - `POST /api/games/sudoku/submit` — Session-guarded HMAC `challenge_token` + SHA-256 `solutionHash` verification and replay-protected `record_game_result`.
- **Logic Grid (`/logic-grid`, 2):**
  - `GET /api/games/logic/next?size=3|4&id=` — Returns lightweight catalog metadata (`id`, `size`, `title`, `solved`) + single selected `payload` (no solutions; IP rate-limited for guests).
  - `POST /api/games/logic/submit` — Session-guarded canonical solution equality check + `record_game_result`.
- **N-Back (`/n-back`, 2):**
  - `GET /api/games/n-back/state` — Session-guarded unlocked level (2 or 3) and qualifying 2-Back count via `get_nback_state`.
  - `POST /api/games/n-back/finish` — Session-guarded session submission via `record_game_result`.
- **Reverse Sequence Recall (`/reverse-recall`, 1):**
  - `POST /api/games/reverse-recall/finish` — Session-guarded session submission (`levels_completed`, `best_length`) via `record_game_result`.
- **Weekend Speed Blitz (`/speed-blitz`, 6):**
  - `GET /api/games/speed-blitz/state` — Session-guarded daily run count (`12/day` cap), current-week best, and all-time personal best via `get_blitz_state`.
  - `POST /api/games/speed-blitz/start` — Session-guarded, rate-limited run creation (`start_blitz_run` RPC, ≤ 160 sanitized questions).
  - `POST /api/games/speed-blitz/answer` — Session-guarded, rate-limited per-answer validation and combo ack via `record_blitz_answer`.
  - `POST /api/games/speed-blitz/finish` — Session-guarded run close via `close_blitz_run` → `record_game_result`.
  - `POST /api/games/speed-blitz/guest/start` — IP rate-limited stateless guest run draw with HMAC-signed `guest_token` (zero DB writes).
  - `POST /api/games/speed-blitz/guest/answer` — IP rate-limited stateless guest answer validation against approved DB bank and `guest_token`.

Server-side answer posture: `sudoku` (standalone and daily stage), `logic_grid`
(standalone and daily stage), and `speed_blitz` (signed-in and guest) keep their
solutions/answers strictly on the server. `word_connections` (daily stage and
standalone), `matrix`, `n_back`, and `reverse_recall` evaluate client-side;
per locked `E0.1`, Phase 3 (`E1.7`) adds signed server session tokens with
minimum plausible durations and per-user throttles across those client-scored
games so all 8 games remain eligible for XP leaderboards.

## 9. RTL & Arabic Requirements

- `<html lang="ar" dir="rtl">`; Radix `DirectionProvider dir="rtl"` for
  shadcn components.
- Tailwind logical utilities only: `ms-/me-/ps-/pe-/start-/end-/
  text-start/text-end`. Do not use `ml-/mr-/pl-/pr-/left-/right-` unless
  intentional.
- Directional icons (arrows, chevrons) mirrored with `rtl:-scale-x-100`.
- Font via `next/font`: IBM Plex Sans Arabic with system fallback.
  Line-height ≥ 1.6 for Arabic.
- Digits: Western (0–9) throughout.
- Mixed content (numbers, URLs, Latin text): wrap in `<bdi>` or
  `dir="auto"`.
- Motion animations: slide direction flips for RTL (use logical sign).
- Toasts, dialogs, dropdowns: verify position/alignment in RTL.
- Grid layouts flow right-to-left; game logic uses indices, never visual
  left/right.
- Share text prefixed with RLM (see 5.3).
- QA: manual check at 360px width in RTL on iOS Safari and Android Chrome.

## 10. Non-Functional Requirements

- Mobile-first (≥ 320px). Primary traffic: mobile.
- LCP < 2.5s on 4G. Initial JS budget < 150 KB gzipped for the home page
  (Phase 2 additions are lazy-loaded per route).
- Accessibility: tap targets ≥ 44px, visible focus, `prefers-reduced-motion`
  respected, color + icon for difficulty, keyboard play on desktop.
- Privacy: anonymous analytics only (§5.5); account data limited to what
  auth and the profile require (email, display name, timezone); no PII
  beyond that; never expose solutions/answers to the client.
- Daily rollover must work without reload when midnight passes (prompt to
  refresh).
- The RLS verification script must pass for every table, including all
  Phase 2 tables.

## 11. Rollout Plan (Phase 2 & Phase 3)

- Phase 2 (`P0–P8` in `tasks.md`, `C0–C5` in `tasks2.md`) is implemented.
- Phase 3 (`E0–E10` in `tasks3.md`) governs security hardening, daily puzzle
  buffer continuity, UX/RTL polish, CRO/analytics, SEO expansion, retention
  upgrades, performance/CWV/PWA hardening, WCAG 2.2 AA accessibility,
  differentiation bets, and closing `P9` launch gates.
- Founder prerequisites: Google/GitHub OAuth app credentials for production
  origins; ongoing puzzle-bank review cadence keeping `daily` ≥ 14 days ahead.

## 12. Locked Decisions & Open Questions

### Locked Phase 3 Founder Decisions (`tasks3.md` `E0.1`)
1. **XP Leaderboard trust model (`E1.7` / `E5.4`):** Keep all 8 games eligible
   for XP leaderboards by issuing signed server session tokens with minimum
   plausible durations and per-user throttles across client-scored games
   (`matrix`, `n_back`, `reverse_recall`, `word_connections`, and daily stages),
   and add a **Weekly XP** board (Sunday 00:00 → Saturday 24:00 `Asia/Riyadh`)
   alongside Cumulative XP.
2. **Authentication mix (`E6.1`):** **OAuth-only (`Google` + `GitHub`)** — keep
   `lib/auth.ts` OAuth-only (`emailAndPassword: { enabled: false }`, without
   Email OTP, Apple Sign-In, or password accounts); focus `E6` on unifying
   `/signin` + `/signup` UX, auto-provisioning `profiles`, Bidi-safe MSA
   display-name validation, self-service account deletion, JSON data export, and
   session hygiene.
3. **Daily Puzzle cadence (`E5.1`):** Keep the **6-stage gauntlet** as the
   single canonical `/daily` mode and replace the binary loss state with tiered
   completion medals (`3–4/6` Bronze, `5/6` Silver, `6/6` Gold, `6/6` zero
   mistakes Flawless) plus confirmed stage skipping across all 6 stages (no
   separate Quick Daily mode).
4. **Dark mode (`E2.1`):** Officially wire `[data-scheme="dark"]` via
   `ThemeProvider` (`next-themes`, `attribute="data-scheme"`,
   `defaultTheme="system"`, `enableSystem`) plus an accessible RTL header theme
   toggle (`light` / `dark` / `system`).
5. **Phase 3 growth bets rollout order (`E9`):** Follow the roadmap ROI order:
   1. `E9.1` Async Friend Duels (`/c/[code]`)
   2. `E9.2` Private Leagues / Clubs
   3. `E9.3` Opt-In Smart Web Push Reminders
   4. `E9.4` Personal Performance Dashboard ("You vs. Past You")
   5. `E9.5` Offline AI-Assisted Editorial Pipeline + Post-Solve Linguistic Notes
   6. `E9.6` Signature Arabic-Native Game — "Roots & Derivation" (`شبكة الجذور`)

### Open Operational Tuning Items
- OAuth redirect/production domain configuration for Google and GitHub.
- Blitz run daily cap (currently `12`) and leaderboard page size (currently
  `20`) — confirm after live traffic.
- Rank thresholds may need tuning once real XP distributions exist.
- Logic Grid and Speed Blitz bank sizes may continue expanding beyond the
  `C2`/`C3` targets (Mini Sudoku uses on-demand server generation).
