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
- Accounts & authentication via Better Auth (email + password, Google + GitHub
  social when credentials exist); guest play without saving.
- Database as the source of truth for all progress; localStorage reduced to
  the analytics anon ID + non-essential UI preferences.
- XP system, cognitive ranks, server streaks, adaptive difficulty, daily
  challenges, leaderboards, achievements.
- New games: Mini Sudoku (4×4 → 6×6 → 9×9), Logic Grid Puzzles, N-Back
  (2-Back → 3-Back), Reverse Sequence Recall, Weekend Speed Blitz (90s, combo,
  weekly DB leaderboard with automatic weekly reset and preserved personal
  bests).
- Home page: all games as individual cards + leaderboard section in the Brain
  Challenge area.
- Copy revision per §2 (pinned description, retired disclaimer, no «بلا
  تسجيل»).
- Mobile PWA shell (`manifest`, Service Worker with `/offline` fallback and
  `NetworkOnly` APIs, mobile bottom navigation, and install prompt).

**Still excluded:** Cognitive Radar, hints/in-game currencies, badges beyond
the §5.10 achievement set, ads/subscriptions/payments, English UI, dialect
support, native app-store binaries, and offline gameplay persistence.

## 5. Functional Requirements

### 5.1 Daily Puzzle (`لغز اليوم` — `/daily`) & Word Connections (`الربط اللغوي` — `/word-connections`)
- **`لغز اليوم` (`daily_puzzle`):** 6-stage sequential daily gauntlet combining all 6 platform games (`word_connections`, `matrix`, `sudoku`, `logic_grid`, `n_back`, `reverse_recall`) in one shared daily run with balanced alternating difficulty (2 easy, 2 medium, 2 hard). Progress is saved stage by stage in `daily_drafts` for signed-in users and in memory for guests; 1 final result per Riyadh day. Sudoku and Logic Grid stages verify answers server-side without exposing solutions.
- **`الربط اللغوي` (`word_connections`):** Standalone, always-available 16-word connections game (4 groups of 4, max 4 mistakes) drawing approved puzzles (`usage = 'bank'` or past `publish_date < today`) with no daily attempt cap.
- 16 shuffled word tiles, 4 hidden groups of 4. Groups have difficulty 1–4
  (easy → hard), color-coded.
- Player selects 4 tiles → Submit. Correct: group reveals, tiles removed.
  Wrong: mistake +1.
- Max 4 mistakes. Fail → reveal all groups.
- If 3 of 4 selected tiles belong to the same group, show "قريب جدًا"
  (one away).
- Controls: Shuffle, Deselect all. Selected tiles cannot exceed 4.
- Color is never the only difference: each difficulty also has a distinct
  icon/shape.
- One attempt per day. After finishing: result screen, share button,
  countdown to next puzzle.
- Puzzle day boundary: midnight Asia/Riyadh (UTC+3), same for all users.
- Puzzle number = days since launch date (`#N`).
- **Signed-in users:** the result (status, guesses, mistakes, time) is stored
  server-side; "already played" state, streak, and restore-after-reload come
  from the database, never from localStorage. One attempt per day is enforced
  server-side (`UNIQUE (user_id, platform_day)`).
- **Guests:** the attempt lives in memory only; reloading restarts it; nothing
  is persisted.

### 5.2 Visual Matrix Memory (practice)
- Start 3×3 grid, 3 tiles lit. Lit for 2s, then hidden. Player taps remembered
  tiles.
- Success: next level (+1 tile; grid grows 3×3 → 4×4 → 5×5 → 6×6 at levels
  4/9/14 — the pinned founder thresholds). Wrong tap: lose 1 of 3 lives; level
  repeats with new pattern.
- Game over at 0 lives. Score = highest level reached. Patterns generated
  client-side, random, no content review needed.
- **Signed-in users:** best level and play count are stored server-side and
  count toward XP (§5.7), daily challenge (§5.9), achievements (§5.10), and
  the Matrix leaderboard category (§5.11). **Guests:** shown in-session only.

### 5.3 Emoji Share
Generated client-side, no solution spoiled.

```
مدارك #12
🟨🟨🟩🟦
🟨🟨🟨🟨
🟩🟩🟩🟩
🟦🟦🟦🟦
🟪🟪🟪🟪
❌ 1 | ⏱ 2:14
madarik.example
```

- One row per guess, each square = the difficulty color of the tile picked.
- Uses Web Share API; fallback: copy to clipboard + toast.
- Prefix text with U+200F (RLM) so line order is correct in mixed chat apps.

### 5.4 Streak
- The canonical platform day is Asia/Riyadh (UTC+3, no DST) — the same day
  that rotates the daily puzzle and the daily challenge. A day counts toward
  the streak when at least one qualifying result is recorded that day:
  any finished game or session (daily puzzle win **or loss**, matrix run,
  sudoku solve, logic solve, N-Back session, reverse-recall session, blitz
  run).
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
  (`user`, `session`, `account`, `verification` tables). Methods: email +
  password; Google and GitHub social providers are configured only when their
  credentials exist in the environment (the app boots without them).
- **Guests can play every game instantly.** Nothing is recorded for a guest.
  Every save-relevant surface (result screens, home stats, leaderboard cards)
  shows a sign-in prompt: «سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة
  الصدارة.»
- Profiles: stable `user_id`, display name (from provider or a chosen MSA
  name), email (auth table), and a stored IANA timezone captured at signup and
  validated with Zod. The timezone is used only for local display; it never
  determines the platform day.
- **Database is the primary source of truth** for progress, achievements,
  scores, streaks, XP, ranks, and leaderboard entries.
- **localStorage may hold only:** the anonymous analytics `anonId`, and
  non-essential UI preferences. Schema key stays `madarik:v1` but version 2
  contains no progress data (§8). Streaks, daily progress, matrix bests, game
  scores, achievements, and account data must never be written to
  localStorage.
- **One-time import:** at first sign-in, when the server has no progress for
  the account and the device holds Phase 1 local data, offer to import it
  (best streak, matrix best level/plays, daily records ≤ 90 days). Zod
  validates everything; the import runs once per device and never fabricates
  data.
- Sessions are httpOnly cookies; every user-data route verifies the session
  server-side before touching the database.

### 5.7 XP (Experience Points)
XP is computed **server-side only**, inside one atomic SQL function
(`record_game_result`, §7). The client never sends XP values.

| Event | XP |
|---|---|
| Daily puzzle win | 100 − 10 × mistakes (floor 40) |
| Daily puzzle loss | 20 |
| Visual Matrix run | 10 × best level reached in the run |
| Mini Sudoku solve | 40 (4×4) / 80 (6×6) / 150 (9×9) |
| Logic Grid solve | per-puzzle `xp_reward` (3×3 = 50, 4×4 = 90) |
| N-Back session | 5 × correct responses (cap 150) + 25 completion bonus |
| Reverse Recall session | 10 × levels completed + 50 session bonus |
| Speed Blitz run | round(score / 10) + 25 when max combo ≥ 10 |
| Daily challenge completion | +50 |
| Streak milestones (3/7/14/30 days) | +25 / +50 / +100 / +200, once each |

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
| Saturday | Daily Word Connections — finish the daily puzzle (win or loss) |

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
| حلّي متكامل | Daily puzzle finished with 0 mistakes |
| سودوكو 6×6 | First 6×6 solve |
| سودوكو 9×9 | First 9×9 solve |
| منطقي بارع | First 4-category logic solve |
| كومبو 10 | Max combo ≥ 10 in one blitz run |
| ثلاثي الأبعاد | 3-Back session with accuracy ≥ 80% |

Unlocks are evaluated inside the same atomic result function; `user_achievements`
guarantees one row per achievement per user.

### 5.11 Leaderboards & fairness (Speed Blitz Weekly & Cumulative XP Only)
- Leaderboards are strictly limited to two database-backed boards: **Weekend Speed Blitz** (weekly Sunday 00:00 → Saturday 24:00 Asia/Riyadh, top 20) and **XP** (cumulative `total_xp` top 20). Per-game leaderboards on Matrix, Sudoku, Logic Grid, N-Back, and Reverse Sequence Recall are removed.
- **All leaderboard data comes from the database.** No hardcoded, mock, or
  static entries anywhere — ever.
- Fairness rule: adaptive difficulty only changes what a user faces in their
  own flow. Leaderboard categories use **fixed conditions**, so a player's
  personal adaptive level never skews rankings:

| Game | Category (fixed condition) | Metric |
|---|---|---|
| Weekend Speed Blitz | Weekly run (90s, same pool rules) | Best score this week |
| Visual Matrix | Standard run (3 lives from level 1) | Best level |
| N-Back | 2-Back and 3-Back, separate | Best session accuracy (≥ 10 decisions) |
| Reverse Recall | Standard session | Best sequence length |
| Mini Sudoku | Per grid size (4×4 / 6×6 / 9×9) | Most puzzles solved |
| Logic Grid | Per size (3×3 / 4-category) | Most puzzles solved |

- **Weekly reset (Speed Blitz):** the weekly window is Sunday 00:00 → Saturday
  24:00 Asia/Riyadh, so the week ends with the Fri–Sat weekend. Each result
  row carries `week_start` (the Riyadh Sunday date); the current leaderboard
  queries the current `week_start`, which makes the reset automatic — no
  scheduled job deletes anything, and past weeks remain queryable history.
  Personal best scores are preserved forever in `game_progress`.
- Leaderboards show the top 20 with display names; ties break to the earliest
  score time. Guests see the board with a sign-in prompt; they never appear
  on it.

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
  `challenge_token` is HMAC-SHA256 signed (`BETTER_AUTH_SECRET`, 24-hour
  validity, verified via `timingSafeEqual`) carrying `{ v, nonce, userId,
  size, solutionHash, issuedAtMs }` and
  `solutionHash = sha256(canonicalJson(solution))`.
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
- Winning posts a result (§5.7 XP, §5.9 challenge, §5.10 achievements,
  §5.11 per-size leaderboard).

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
- The session result (n level, accuracy, responses) posts server-side and
  feeds XP, the daily challenge, achievements, and the per-level leaderboard
  category.

### 5.15 Reverse Sequence Recall
- The game shows a sequence of digits (length starts at 3), then hides it
  after a display window (600 ms per digit, minimum 1.5 s), then requires
  reproducing it **in reverse order** via a numeric keypad.
- Correct reversal: +1 length (cap 9). Wrong reversal: lose 1 of 3 lives and
  repeat the same length with a new sequence. 0 lives ends the session.
- Score = the highest length completed in the session; result posts
  server-side and feeds XP, the daily challenge, achievements, and the
  best-length leaderboard.

### 5.16 Weekend Speed Blitz
- Always available (the name marks it as the weekend-centered weekly event;
  the weekly window closes at the end of the Fri–Sat weekend).
- **Fixed duration: 90 seconds.** A continuous stream of mental questions
  (arithmetic, number sequences, odd-one-out, small patterns) drawn from a
  large approved DB question bank (target ≥ 3,000 approved questions: ≥ 1,000
  per tier across the four types); one question on screen at a time, no
  per-question timer.
- **Bounded server-issued questions:** starting a run draws a bounded random
  sample via Postgres `draw_blitz_questions` RPC using per-tier `LIMIT` (at
  most 160 rows per run: 60 tier-1 / 40 tier-2 / 60 tier-3) over the serving
  index, returning `(id, tier, payload)` without answers and recording the
  issued question IDs on signed-in run rows (or signed guest tokens).
- **Real-time score updates:** the client posts each answer as it happens;
  the server validates it (issued ID, within the 90 s window + 5 s close
  grace), computes correctness, points, and the combo, and acks instantly.
  The UI reconciles an optimistic display with each ack.
- **Combo:** consecutive correct answers; every correct answer after the 3rd
  consecutive earns +1 bonus point (max combo tracked). Question difficulty
  tier follows the live combo (up on streaks, down after a miss).
- Points per question by tier: 2 / 3 / 5 (tier 1/2/3). Max score is bounded
  by the tier ladder and the run cap (12 runs/day per user, server-enforced).
- **Rewards:** XP = round(score / 10) + 25 when max combo ≥ 10 (§5.7), daily
  challenge credit on Fridays (§5.9), and the «كومبو 10» achievement (§5.10).
- **Personal high score:** best score ever, stored in `game_progress`,
  preserved across weekly resets.
- **Genuine weekly leaderboard:** DB-computed over the current `week_start`
  (§5.11). No client-trusted scores: the score on the board is the server's
  recomputation from validated answers only.

### 5.17 Home & Brain Challenge area
- **Order of the home page:** Hero → `لغز اليوم` (`TodayPuzzleCard`, 6-stage daily gauntlet at `/daily`) → Middle account/profile/rank/XP/streak/daily-challenge strip (`ProfileStreakStrip`) → Weekend Speed Blitz spotlight (`90 ثانية`) + Leaderboard section (`التحدّي السريع` weekly & `نقاط الخبرة` cumulative only) → Brain Challenges directory (`تحديات الدماغ`: 6 individual cards starting with `الربط اللغوي` at `/word-connections`, `ذاكرة المصفوفة`, `سودوكو الصغير`, `الألغاز المنطقية`, `N-Back`, `الاستدعاء العكسي`).
- Hero carries the pinned §2 sentence. Below it: today's puzzle card, the
  profile/streak strip (server data; guests get the sign-in prompt), then the
  Brain Challenge area («تحديات الدماغ»).
- The Brain Challenge area lists **all available games as individual cards**,
  each navigating to its game page: لغز اليوم، ذاكرة المصفوفة، سودوكو الصغير،
  الألغاز المنطقية، N-Back، الاستدعاء العكسي، التحدّي السريع (its own
  dedicated card with distinct styling).
- A **Leaderboard section** lives inside the Brain Challenge area: the Speed
  Blitz weekly board plus tabs for the other fixed-condition categories
  (§5.11), rendered only from live database queries.
- The difficulty legend stays.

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
non-zero on any unprovable item; nothing unreviewed is ever published for
`daily_connections`, `logic_grid`, or `speed_blitz`.

## 7. Data Model (Supabase, Postgres)

Existing tables (unchanged): `puzzles`, `events` with their RLS.

New tables — all with `RLS enabled` and **no public policies** (deny-by-
default; access only through server routes using the service-role client or
the privileged auth connection):

- **Better Auth tables** (CLI-generated, reviewed): `user`, `session`,
  `account`, `verification`.
- **`profiles`** — `id uuid pk fk user.id on delete cascade`,
  `display_name`, `timezone` (IANA, default `Asia/Riyadh`), `created_at`,
  `updated_at`.
- **`game_progress`** — `pk (user_id, game)`; `best_level`, `best_score`,
  `best_length`, `solves`, `plays`, `unlocked jsonb` (sudoku sizes,
  n-back level), `updated_at`.
- **`game_results`** — `id`, `user_id`, `game`, `platform_day date`,
  `mode` (e.g., sudoku size, n-back level), `score`, `xp_awarded`,
  `payload jsonb` (zod-validated server-side), `created_at`. Indexes on
  `(user_id, platform_day)`, `(game, platform_day)`,
  `(game, week-derived, score)` as needed by the leaderboard queries, and a
  partial unique index on `(user_id, (payload ->> 'challenge_nonce'))`
  `WHERE game = 'sudoku' AND payload ? 'challenge_nonce'` to prevent replay of
  on-demand generated Sudoku challenges.
- **`daily_challenge_completions`** — `pk (user_id, challenge_date)`,
  `created_at`.
- **`user_milestones`** — `pk (user_id, milestone)`; streak milestone grants.
- **`achievements`** — `key pk`, `title`, `description`; **`user_achievements`**
  — `pk (user_id, achievement_key)`, `unlocked_at`.
- **`sudoku_puzzles`** — `id`, `size (4|6|9)`, `payload jsonb` (givens),
  `solution jsonb`, `status (draft|approved)`, `created_at`. Retained in schema
  for legacy compatibility (`payload.puzzle_id` on historical `game_results`);
  active gameplay writes and reads zero rows from this table.
- **`logic_puzzles`** — `id`, `size`, `payload jsonb` (categories, items,
  clues), `solution jsonb`, `status`, `created_at`.
- **`blitz_questions`** — `id`, `type`, `tier (1|2|3)`, `payload jsonb`
  (prompt, options), `answer`, `status`, `created_at`, indexed on
  `(tier, status)` (`blitz_questions_serving_idx`).
- **`blitz_runs`** — `id`, `user_id`, `week_start date`, `question_ids uuid[]`,
  `started_at`, `closed_at`, `score`, `correct`, `wrong`, `max_combo`,
  `status (open|closed)`.

Integrity rules:
- `UNIQUE (user_id, platform_day)` on the daily-puzzle result rows,
  `UNIQUE (user_id, challenge_date)` on completions, and the partial unique
  index on `(user_id, (payload ->> 'challenge_nonce'))` for generated Sudoku
  challenges — double-counting is impossible at the schema level.
- **`record_game_result(user, game, platform_day, mode, payload, score)`** —
  a single SQL function (security definer, pinned `search_path`) that
  validates, inserts the result, awards XP within the daily cap, updates
  `game_progress`, recomputes the streak, grants milestones, credits the
  daily challenge, and unlocks achievements — atomically, in one rpc call
  from the service-role client. For `sudoku`, accepts valid UUID
  `payload.challenge_nonce` (rejecting duplicates with
  `SUDOKU_ALREADY_SUBMITTED`) alongside legacy `payload.puzzle_id`.
- **`draw_blitz_questions(p_t1, p_t2, p_t3)`** — `SECURITY DEFINER`
  (`search_path = ''`, `service_role`-only) SQL function that draws bounded
  random approved rows per tier using `LIMIT` over
  `blitz_questions_serving_idx` and returns `(id, tier, payload)` without
  `answer`. Any lightweight `logic_puzzles` catalog RPC follows the same
  `SECURITY DEFINER`, `search_path = ''`, `service_role`-only, `verify:rls`
  rules.

## 8. Technical Architecture

- Next.js App Router + TypeScript; Tailwind; shadcn/ui; Lucide; Motion;
  canvas-confetti (win only, reduced motion respected). Read
  `node_modules/next/dist/docs/` before writing code (AGENTS.md note).
- **Auth:** Better Auth (`better-auth` + `kysely` + `pg`) connected to the
  same Postgres via `AUTH_DATABASE_URL` (the Supabase connection pooler; note
  transaction-mode pooling disables prepared statements — use the session
  pooler or disable prepared statements in the pg options). Server instance
  in `lib/auth.ts` (server-only), client in `lib/auth-client.ts`, catch-all
  route handler at `app/api/auth/[...all]/route.ts`.
- **State:** TanStack Query for all server data (`/api/daily`, `/api/me`,
  leaderboards, game payloads). Zustand with `persist` remains only for the
  anonymous analytics `anonId` and non-essential UI preferences — version 2,
  Zod-validated, corrupt-safe:

```ts
{
  v: 2,
  anonId: string,
  prefs: { /* non-essential UI settings only */ }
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
  score/combo/tier, sudoku generator/uniqueness and challenge-token
  verification, sudoku and logic-grid validation; route tests with mocked
  Supabase/auth; the RLS verification script extended to every new table and
  server-only RPC.

Endpoints:

- `GET /api/daily` → today's puzzle `{ number, payload }` (unchanged).
- `POST /api/events` → anonymous analytics (unchanged).
- Auth: `/api/auth/*` (Better Auth catch-all).
- `GET /api/me` → profile, XP, rank, streak, progress, achievements, daily
  challenge state.
- `GET /api/leaderboards?game=&category=` → DB-backed boards.
- `POST /api/games/daily/finish` · `POST /api/games/matrix/finish` —
  results for the existing games.
- `GET /api/games/sudoku/next?size=` → `{ puzzle: { challenge_token, size,
  payload: { givens } }, repeat: false, unlocks }` (zero DB queries for
  guests; `game_results` unlock check only for signed-in players) ·
  `POST /api/games/sudoku/submit` → `{ challenge_token, solution }` (HMAC +
  `solutionHash` + `challenge_nonce` replay check).
- `GET /api/games/logic/next` → lightweight catalog metadata
  (`{ id, size, title, solved }[]`) plus full `payload` for the single
  selected puzzle only · `POST /api/games/logic/submit`.
- `POST /api/games/n-back/finish` · `POST /api/games/reverse-recall/finish`.
- `POST /api/games/speed-blitz/start` → `{ runId, questions[] }` (bounded
  ≤ 160-row draw via `draw_blitz_questions`, no answers)
  · `POST /api/games/speed-blitz/answer` → per-answer ack
  · `POST /api/games/speed-blitz/finish`.

Known accepted risk (unchanged): the daily puzzle's solution is in the client
payload (Wordle-style); cheating is tolerated there. Sudoku, Logic Grid, and
Speed Blitz keep their solutions/answers server-side, which is what makes
their leaderboards meaningful.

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

## 11. Rollout Plan (Phase 2)

- Land in the order fixed by tasks.md: P0 docs → P1 auth → P2 data layer →
  P3/P4 (daily migration ∥ engines/banks) → P5 game pages → P6 home → P7
  copy → P8 profile → P9 QA.
- Founder prerequisites: Google/GitHub OAuth app credentials for production
  origins; human review time for the three new content banks.
- Ship behind nothing — each milestone is verified live before the next
  starts; the copy pass (P7) lands only once the surfaces it revises exist.

## 12. Open Questions

- OAuth redirect/production domain configuration for Google and GitHub.
- Blitz run daily cap (proposed 12) and leaderboard page size (proposed 20)
  — confirm after live data.
- Rank thresholds may need tuning once real XP distributions exist.
- Logic Grid and Speed Blitz bank sizes may continue expanding beyond the C2/C3
  targets (Mini Sudoku uses on-demand server generation).
