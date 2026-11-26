# Madarik (مدارك) — PRD

**Summary:** Madarik is a free Arabic web platform for daily mental challenges: word-connection puzzles, visual memory, sequence/N-Back, and logic grids. Target user: someone who feels scattered or forgetful and wants a short, fun daily habit. It is entertainment, not therapy. MVP ships one shared daily puzzle plus one practice game, emoji sharing, and a local streak, with no sign-up. Goal: validate daily-return demand within 4 weeks.

**Language & direction:** Arabic only (Modern Standard Arabic). **The entire UI is RTL** (`lang="ar" dir="rtl"`). See §9.

## 1. Problem & User

- User: Arabic speaker, any age 16+, complains of poor focus/memory, wants something engaging, not a "course".
- Current alternatives: Wordle-style clones, translated Western brain apps, nothing.
- Need: 2–5 minute daily activity, instant start, shareable result, Arabic-native content.
- Hypothesis: a shared daily Arabic puzzle + streak + share grid creates a return habit.

## 2. Positioning & Claims (hard rules)

- Positioned as "fun daily mental challenge". Not a medical/therapeutic tool.
- Forbidden in all copy: treat/cure, improves memory, boosts concentration, ADHD, "scientifically proven".
- Required disclaimer (footer + About): «مدارك تحدٍّ ذهني ترفيهي وليس أداة علاجية أو طبية، ولا يَعِد بتحسين الذاكرة أو التركيز.»
- Progress shown only as in-game performance (streak, best level, solve time).

## 3. Goals & Success Metrics

Pilot launch. Measure at 4 weeks post-launch.

| Metric | Target |
|---|---|
| D7 retention (first-visit cohort) | ≥ 15% |
| Daily players | Week-over-week growth |
| Daily puzzle completion (started → finished) | ≥ 60% |
| Share rate (finished → share click) | ≥ 10% |

Decision rule: D7 ≥ 15% continue to Phase 2; 8–15% iterate on retention loop; < 8% stop or pivot.

## 4. Scope by Phase

**Phase 1 (MVP):**
- Daily Word Connections puzzle (global, same for all).
- Visual Matrix Memory (unlimited practice).
- Emoji share grid.
- Local streak.
- Home, About/disclaimer pages.
- Anonymous analytics.

**Phase 2:** N-Back + Sequence Recall, Daily Brain Workout (3 puzzles, 3 min), Freeze Shields, PWA.
**Phase 3:** Logic grids + Sudoku, Supabase Auth (optional sync), Cognitive Radar, Tiers + adaptive unlock.
**Phase 4:** Hints economy, Mastery Badges, Weekend Speed Blitz + leaderboard.

**Non-goals (MVP):** accounts, leaderboards, badges, hints, radar, ads, payments, dialects, English UI, native apps.

## 5. MVP Functional Requirements

### 5.1 Daily Word Connections
- 16 shuffled word tiles, 4 hidden groups of 4. Groups have difficulty 1–4 (easy → hard), color-coded.
- Player selects 4 tiles → Submit. Correct: group reveals, tiles removed. Wrong: mistake +1.
- Max 4 mistakes. Fail → reveal all groups.
- If 3 of 4 selected tiles belong to the same group, show "قريب جدًا" (one away).
- Controls: Shuffle, Deselect all. Selected tiles cannot exceed 4.
- Color is never the only difference: each difficulty also has a distinct icon/shape.
- State persists locally mid-game (refresh-safe).
- One attempt per day. After finishing: result screen, share button, countdown to next puzzle.
- Puzzle day boundary: midnight Asia/Riyadh (UTC+3), same for all users.
- Puzzle number = days since launch date (`#N`).

### 5.2 Visual Matrix Memory (practice)
- Start 3×3 grid, 3 tiles lit. Lit for 2s, then hidden. Player taps remembered tiles.
- Success: next level (+1 tile; grid grows 3×3 → 4×4 → 5×5 → 6×6 at set thresholds). Wrong tap: lose 1 of 3 lives; level repeats with new pattern.
- Game over at 0 lives. Score = highest level reached. Best level stored locally.
- Patterns generated client-side, random, no content review needed.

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
- Increments when the day's puzzle is finished (solved or failed).
- Rule on finish: `lastDate == yesterday` → +1; `lastDate == today` → no change; else → 1.
- Stores current and best streak. Displayed on home and result screen.
- Local only in MVP; clearing storage loses it (state this in UI on About page).

### 5.5 Anonymous Analytics
Events: `first_visit`, `daily_started`, `daily_finished` (result, mistakes, time), `share_clicked`, `matrix_played` (level).
Identified by random `anon_id` (UUID in localStorage). No PII, no cookies beyond storage. Disclose on About page.

## 6. Content Pipeline

- Generation: offline script calls the OpenRouter API with a DeepSeek model to produce puzzle JSON (batches of 10).
- Validation: zod schema check, then automated checks: 16 unique words, exactly 4 groups of 4, no word in two groups, no duplicates after Arabic normalization (strip tashkeel, unify أ/إ/آ→ا, ى→ي, ة/ه).
- Human review (founder), checklist per puzzle:
  1. Modern Standard Arabic, no dialect-only words.
  2. Every word fits exactly one group; red herrings allowed only if the true group is still unambiguous.
  3. Group labels correct and culturally neutral/appropriate.
  4. Difficulty ordering sensible (1 easy → 4 hard).
  5. No offensive, political, or religiously sensitive content.
- Rule: status `approved` only after review. Unreviewed never published.
- Launch stock: ≥ 60 approved puzzles. Keep ≥ 14 days of buffer ahead at all times.
- Review budget: ~5–10 min per puzzle.

Puzzle JSON:
```json
{
  "id": "uuid",
  "type": "word_connections",
  "groups": [
    { "label": "string", "difficulty": 1, "words": ["w1","w2","w3","w4"] }
  ]
}
```

## 7. Data Model (Supabase, Postgres)

`puzzles`
- `id uuid pk`, `type text`, `payload jsonb`, `status text` (`draft|approved`), `publish_date date unique nullable`, `created_at`.

`events`
- `id bigint pk`, `anon_id uuid`, `event text`, `props jsonb`, `puzzle_date date`, `created_at`.

RLS:
- `puzzles`: no public select. Daily puzzle served only through server route.
- `events`: no public access. Insert only via server route (service role).

D7 retention computed by SQL: cohort = first `first_visit` date per `anon_id`; returned = any event on day +7 (±0 days, also report ±1 window).

## 8. Technical Architecture

- Next.js App Router + TypeScript; Tailwind; shadcn/ui; Lucide; Motion; canvas-confetti (on win only, respects reduced motion).
- State: Zustand with `persist` (localStorage, key `madarik:v1`). TanStack Query for `GET /api/daily`.
- Backend: Next.js route handlers → Supabase (server-side client only). zod validates all inputs/outputs.
- Hosting: Vercel. Daily puzzle response cached until next Asia/Riyadh midnight.
- Tests (vitest) on pure game logic in `/lib/game`: group validation, one-away detection, mistake counting, emoji grid builder, streak update, date/day-boundary helpers, matrix level progression, Arabic normalization.

Endpoints:
- `GET /api/daily` → today's puzzle `{ number, payload }`. Never returns future puzzles.
- `POST /api/events` → body validated by zod, rate-limited by IP.

Local storage schema (zod-validated on load; on failure, reset and continue):
```ts
{
  v: 1,
  anonId: string,
  streak: { current: number, best: number, lastDate: string | null },
  daily: Record<string /* YYYY-MM-DD */, {
    status: "in_progress" | "won" | "lost",
    guesses: number[][],      // tile difficulty per guess
    mistakes: number,
    timeMs: number
  }>,
  matrix: { bestLevel: number, plays: number }
}
```

Known accepted risk: solution is in client payload (Wordle-style); cheating is tolerated.

## 9. RTL & Arabic Requirements

- `<html lang="ar" dir="rtl">`; Radix `DirectionProvider dir="rtl"` for shadcn components.
- Tailwind logical utilities only: `ms-/me-/ps-/pe-/start-/end-/text-start/text-end`. Do not use `ml-/mr-/pl-/pr-/left-/right-` unless intentional.
- Directional icons (arrows, chevrons) mirrored with `rtl:-scale-x-100`.
- Font via `next/font`: IBM Plex Sans Arabic (or Cairo) with system fallback. Line-height ≥ 1.6 for Arabic.
- Digits: Western (0–9) throughout.
- Mixed content (numbers, URLs, Latin text): wrap in `<bdi>` or `dir="auto"`.
- Motion animations: slide direction flips for RTL (use logical sign).
- Toasts, dialogs, dropdowns: verify position/alignment in RTL.
- Grid layouts flow right-to-left; game logic uses indices, never visual left/right.
- Share text prefixed with RLM (see 5.3).
- Phase 3: verify Recharts radar label rendering in RTL.
- QA: manual check at 360px width in RTL on iOS Safari and Android Chrome.

## 10. Non-Functional Requirements

- Mobile-first (≥ 320px). Primary traffic: mobile.
- LCP < 2.5s on 4G. Initial JS budget < 150 KB gzipped for the home page.
- Accessibility: tap targets ≥ 44px, visible focus, `prefers-reduced-motion` respected, color + icon for difficulty, keyboard play on desktop.
- Privacy: no PII collected. Anonymous events only.
- Daily rollover must work without reload when midnight passes (prompt to refresh).

## 11. Launch Plan (pilot)

- No paid acquisition. Release to friends/family and small Arabic communities to test interest.
- Seed share grid on X/TikTok/WhatsApp manually.
- Week 4: read metrics (§3), apply decision rule.


## 12. Open Questions

- Domain name and launch date (puzzle #1 date).
- Final MVP second game: Matrix Memory (assumed) vs N-Back.
- Whether to add dialect-flavored puzzles later.