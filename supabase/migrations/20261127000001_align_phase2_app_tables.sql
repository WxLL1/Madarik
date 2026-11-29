-- Aligns the Phase 2 app tables with the PRD §7 data model. The previous
-- uncommitted attempt diverged in names, missing columns, and missing
-- integrity rules; every table below is empty (verified 2026-11-27), so the
-- alignment loses no data. The real data (puzzles: 60 rows, events: 396) is
-- untouched by this migration.

begin;

-- The stale progression functions take p_xp from the caller, which violates
-- PRD §5.7 (XP is computed inside the atomic function only). P2.2 recreates
-- them to spec; nothing calls them yet.
drop function if exists public.record_game_result(
  text, date, text, text, integer, jsonb, integer, jsonb, date, jsonb
);
drop function if exists public.record_blitz_answer(uuid, bigint, text);
drop function if exists public.close_blitz_run(uuid);

-- PRD §7 profiles: identity display data + the stored IANA timezone. The id
-- is text (not uuid) because Better Auth's user.id is text holding UUID
-- values; the foreign key requires matching types.
create table public.profiles (
  id text primary key references public."user" ("id") on delete cascade,
  display_name text,
  timezone text not null default 'Asia/Riyadh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- PRD §5.10 pinned achievement set: server-side unlocks, one row per user
-- per achievement (user_achievements), so the catalog must exist first.
create table public.achievements (
  key text primary key,
  title text not null,
  description text not null
);

insert into public.achievements (key, title, description) values
  ('first_result', 'البداية', 'أول نتيجة مسجّلة في أي لعبة.'),
  ('streak_3', 'سلسلة 3', 'بلوغ سلسلة 3 أيام متتالية.'),
  ('streak_7', 'سلسلة 7', 'بلوغ سلسلة 7 أيام متتالية.'),
  ('streak_30', 'سلسلة 30', 'بلوغ سلسلة 30 يومًا متتاليًا.'),
  ('matrix_level_5', 'ذاكرة حادة', 'بلوغ المستوى 5 في ذاكرة المصفوفة.'),
  ('daily_perfect', 'حلّي متكامل', 'إنهاء لغز اليوم دون أي خطأ.'),
  ('sudoku_6x6', 'سودوكو 6×6', 'أول حل لشبكة 6×6.'),
  ('sudoku_9x9', 'سودوكو 9×9', 'أول حل لشبكة 9×9.'),
  ('logic_first_4cat', 'منطقي بارع', 'أول حل لألغاز بأربع فئات.'),
  ('blitz_combo_10', 'كومبو 10', 'بلوغ كومبو 10 في تشغيلة واحدة.'),
  ('nback_3back_80', 'ثلاثي الأبعاد', 'جلسة 3-Back بدقة 80% أو أعلى.')
on conflict (key) do nothing;

-- PRD §7 game_progress: pk (user_id, game) with best_level, best_score,
-- best_length, solves, plays, unlocked. The old shape keyed on a redundant
-- category column and lacked best_length (Reverse Sequence Recall bests).
alter table public.game_progress drop constraint game_progress_pkey;
alter table public.game_progress drop column category;
alter table public.game_progress
  add column best_length integer not null default 0;
alter table public.game_progress
  add constraint game_progress_pkey primary key (user_id, game);

drop index if exists public.game_progress_leaderboard_score_idx;
drop index if exists public.game_progress_leaderboard_solves_idx;
create index game_progress_leaderboard_score_idx
  on public.game_progress (game, best_score desc);
create index game_progress_leaderboard_level_idx
  on public.game_progress (game, best_level desc);
create index game_progress_leaderboard_length_idx
  on public.game_progress (game, best_length desc);

-- PRD §7 game_results: the mode column names the fixed leaderboard condition
-- (sudoku grid size, n-back level, ...). The daily partial-unique index
-- (user_id, platform_day) where game = 'daily_connections' already exists.
alter table public.game_results rename column category to mode;

create index if not exists game_results_user_day_idx
  on public.game_results (user_id, platform_day);
create index if not exists game_results_game_day_idx
  on public.game_results (game, platform_day);

-- PRD §7 user_achievements: pk (user_id, achievement_key) over the
-- achievements catalog.
alter table public.user_achievements rename column achievement to achievement_key;
alter table public.user_achievements drop constraint user_achievements_pkey;
alter table public.user_achievements
  add constraint user_achievements_pkey primary key (user_id, achievement_key);
alter table public.user_achievements
  add constraint user_achievements_achievement_key_fkey
  foreign key (achievement_key) references public.achievements (key);

-- PRD §7 blitz_questions: tier (1|2|3) labels must match the difficulty
-- metadata (PRD §6), and only approved rows are servable. The rename carries
-- the old difficulty range check with the column, so it is replaced by a
-- tier-named check; the status check already exists (uncommitted attempt).
alter table public.blitz_questions rename column difficulty to tier;
alter table public.blitz_questions
  drop constraint if exists blitz_questions_difficulty_check;
alter table public.blitz_questions
  add constraint blitz_questions_tier_check check (tier in (1, 2, 3));
drop index if exists public.blitz_questions_serving_idx;
create index blitz_questions_serving_idx on public.blitz_questions (tier, status);

-- PRD §7 blitz_runs: guests are never recorded, so user_id is NOT NULL.
-- question_ids stays bigint[] to match blitz_questions.id (bigint identity) —
-- the PRD's uuid[] assumed uuid question ids.
alter table public.blitz_runs alter column user_id set not null;
create index if not exists blitz_runs_week_leaderboard_idx
  on public.blitz_runs (week_start, score desc);
create index if not exists blitz_runs_user_idx
  on public.blitz_runs (user_id);

-- Sudoku XP is fixed per grid size (PRD §5.7: 40/80/150), so a per-puzzle
-- reward would drift from the spec; Logic Grid keeps its per-puzzle
-- xp_reward (PRD §5.7). The size/status checks already exist from the
-- uncommitted attempt (verified against information_schema 2026-11-27).
alter table public.sudoku_puzzles drop column if exists xp_reward;

commit;
