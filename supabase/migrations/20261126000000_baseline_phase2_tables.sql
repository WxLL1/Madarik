-- Phase 2 baseline schema: accounts (Better Auth), progression systems, and game banks.
-- Restores the pre-alignment DDL that previously lived only on the live database so
-- `supabase/migrations/` can rebuild a clean database from scratch without gaps.
-- Pre-alignment indexes whose columns are later renamed or dropped are guarded by
-- `information_schema.columns` checks so this file remains safe if re-evaluated.

begin;

-- ============================================================
-- Better Auth tables (pre-reconciliation snake_case baseline)
-- ============================================================

create table if not exists public."user" (
  id text primary key,
  name text not null,
  email text not null,
  email_verified boolean not null default false,
  image text,
  timezone text not null default 'Asia/Riyadh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user'
      and column_name = 'email'
  ) then
    create unique index if not exists user_email_unique on public."user" (email);
  end if;
end $$;

create table if not exists public."session" (
  id text primary key,
  expires_at timestamptz not null,
  token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ip_address text,
  user_agent text,
  user_id text not null references public."user" (id) on delete cascade
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'session'
      and column_name = 'token'
  ) then
    create unique index if not exists session_token_unique on public."session" (token);
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'session'
      and column_name = 'user_id'
  ) then
    create index if not exists session_user_id_idx on public."session" (user_id);
  end if;
end $$;

create table if not exists public."account" (
  id text primary key,
  user_id text not null references public."user" (id) on delete cascade,
  account_id text not null,
  provider_id text not null,
  access_token text,
  refresh_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  id_token text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'account'
      and column_name = 'user_id'
  ) then
    create index if not exists account_user_id_idx on public."account" (user_id);
  end if;
end $$;

create table if not exists public.verification (
  id text primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists verification_identifier_idx
  on public.verification (identifier);

-- ============================================================
-- Progression state
-- ============================================================

create table if not exists public.user_stats (
  user_id text primary key references public."user" (id) on delete cascade,
  total_xp integer not null default 0,
  xp_day date,
  xp_today integer not null default 0,
  current_streak integer not null default 0,
  best_streak integer not null default 0,
  streak_last_day date,
  updated_at timestamptz not null default now()
);

create table if not exists public.game_results (
  id bigint generated always as identity primary key,
  user_id text not null references public."user" (id) on delete cascade,
  game text not null,
  platform_day date not null,
  category text,
  score integer not null default 0,
  payload jsonb not null default '{}'::jsonb,
  xp_awarded integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists game_results_daily_unique
  on public.game_results (user_id, platform_day)
  where game = 'daily_connections';

create index if not exists game_results_user_history_idx
  on public.game_results (user_id, game, created_at desc);

create index if not exists game_results_day_idx
  on public.game_results (platform_day);

create index if not exists game_results_blitz_week_idx
  on public.game_results (created_at, score desc)
  where game = 'speed_blitz';

create table if not exists public.game_progress (
  user_id text not null references public."user" (id) on delete cascade,
  game text not null,
  category text not null default 'default',
  best_level integer not null default 0,
  best_score integer not null default 0,
  solves integer not null default 0,
  plays integer not null default 0,
  unlocked jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, game, category)
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'game_progress'
      and column_name = 'category'
  ) then
    create index if not exists game_progress_leaderboard_score_idx
      on public.game_progress (game, category, best_score desc);

    create index if not exists game_progress_leaderboard_solves_idx
      on public.game_progress (game, category, solves desc);
  end if;
end $$;

create table if not exists public.daily_challenge_completions (
  user_id text not null references public."user" (id) on delete cascade,
  challenge_date date not null,
  bonus_xp integer not null default 50,
  completed_at timestamptz not null default now(),
  primary key (user_id, challenge_date)
);

create table if not exists public.user_milestones (
  user_id text not null references public."user" (id) on delete cascade,
  milestone text not null,
  xp_awarded integer not null default 0,
  awarded_at timestamptz not null default now(),
  primary key (user_id, milestone)
);

create table if not exists public.user_achievements (
  user_id text not null references public."user" (id) on delete cascade,
  achievement text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement)
);

-- ============================================================
-- Game content banks
-- ============================================================

create table if not exists public.sudoku_puzzles (
  id bigint generated always as identity primary key,
  size smallint not null check (size in (4, 6, 9)),
  payload jsonb not null,
  solution jsonb not null,
  xp_reward integer not null,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  created_at timestamptz not null default now()
);

create index if not exists sudoku_puzzles_serving_idx
  on public.sudoku_puzzles (size, status);

create table if not exists public.logic_puzzles (
  id bigint generated always as identity primary key,
  size smallint not null check (size in (3, 4)),
  payload jsonb not null,
  solution jsonb not null,
  xp_reward integer not null,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  created_at timestamptz not null default now()
);

create index if not exists logic_puzzles_serving_idx
  on public.logic_puzzles (size, status);

create table if not exists public.blitz_questions (
  id bigint generated always as identity primary key,
  type text not null,
  difficulty smallint not null check (difficulty between 1 and 3),
  payload jsonb not null,
  answer text not null,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  created_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'blitz_questions'
      and column_name = 'difficulty'
  ) then
    create index if not exists blitz_questions_serving_idx
      on public.blitz_questions (difficulty, status);
  end if;
end $$;

create table if not exists public.blitz_runs (
  id uuid primary key default gen_random_uuid(),
  user_id text references public."user" (id) on delete set null,
  week_start date not null,
  question_ids bigint[] not null,
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  status text not null default 'open' check (status in ('open', 'closed')),
  score integer not null default 0,
  max_combo integer not null default 0,
  correct integer not null default 0,
  wrong integer not null default 0,
  combo integer not null default 0
);

create index if not exists blitz_runs_open_idx
  on public.blitz_runs (started_at)
  where status = 'open';

-- ============================================================
-- Deny-by-default RLS & public privilege revocation
-- ============================================================

alter table public."user" enable row level security;
alter table public."session" enable row level security;
alter table public."account" enable row level security;
alter table public.verification enable row level security;
alter table public.user_stats enable row level security;
alter table public.game_results enable row level security;
alter table public.game_progress enable row level security;
alter table public.daily_challenge_completions enable row level security;
alter table public.user_milestones enable row level security;
alter table public.user_achievements enable row level security;
alter table public.sudoku_puzzles enable row level security;
alter table public.logic_puzzles enable row level security;
alter table public.blitz_questions enable row level security;
alter table public.blitz_runs enable row level security;

revoke all privileges on table
  public."user",
  public."session",
  public."account",
  public.verification,
  public.user_stats,
  public.game_results,
  public.game_progress,
  public.daily_challenge_completions,
  public.user_milestones,
  public.user_achievements,
  public.sudoku_puzzles,
  public.logic_puzzles,
  public.blitz_questions,
  public.blitz_runs
from public, anon, authenticated;

commit;
