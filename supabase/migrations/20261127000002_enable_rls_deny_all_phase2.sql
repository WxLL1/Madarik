-- Deny-by-default RLS for every Phase 2 table (PRD §7), following the
-- puzzles/events pattern: no policies are created intentionally — API roles
-- must not read or write these tables directly. The service role bypasses RLS
-- for server-only routes, and Better Auth uses the direct pooler connection
-- as the database owner path. Statements are idempotent: the tables were
-- created by different (uncommitted) migrations and already carry RLS.

begin;

alter table public."user" enable row level security;
alter table public."session" enable row level security;
alter table public."account" enable row level security;
alter table public."verification" enable row level security;
alter table public."rateLimit" enable row level security;
alter table public.profiles enable row level security;
alter table public.user_stats enable row level security;
alter table public.game_progress enable row level security;
alter table public.game_results enable row level security;
alter table public.daily_challenge_completions enable row level security;
alter table public.user_milestones enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.sudoku_puzzles enable row level security;
alter table public.logic_puzzles enable row level security;
alter table public.blitz_questions enable row level security;
alter table public.blitz_runs enable row level security;

-- Second boundary: object privileges. PUBLIC covers every role; anon and
-- authenticated are listed explicitly because they are the roles exposed
-- through Supabase API keys.
revoke all privileges on table public."user" from public, anon, authenticated;
revoke all privileges on table public."session" from public, anon, authenticated;
revoke all privileges on table public."account" from public, anon, authenticated;
revoke all privileges on table public."verification" from public, anon, authenticated;
revoke all privileges on table public."rateLimit" from public, anon, authenticated;
revoke all privileges on table public.profiles from public, anon, authenticated;
revoke all privileges on table public.user_stats from public, anon, authenticated;
revoke all privileges on table public.game_progress from public, anon, authenticated;
revoke all privileges on table public.game_results from public, anon, authenticated;
revoke all privileges on table public.daily_challenge_completions from public, anon, authenticated;
revoke all privileges on table public.user_milestones from public, anon, authenticated;
revoke all privileges on table public.achievements from public, anon, authenticated;
revoke all privileges on table public.user_achievements from public, anon, authenticated;
revoke all privileges on table public.sudoku_puzzles from public, anon, authenticated;
revoke all privileges on table public.logic_puzzles from public, anon, authenticated;
revoke all privileges on table public.blitz_questions from public, anon, authenticated;
revoke all privileges on table public.blitz_runs from public, anon, authenticated;

-- Identity sequences are not part of the public API either.
revoke all privileges on sequence public.game_results_id_seq
  from public, anon, authenticated;
revoke all privileges on sequence public.blitz_questions_id_seq
  from public, anon, authenticated;
revoke all privileges on sequence public.logic_puzzles_id_seq
  from public, anon, authenticated;
revoke all privileges on sequence public.sudoku_puzzles_id_seq
  from public, anon, authenticated;

commit;
