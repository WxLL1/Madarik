-- P3.1/P3.2: the server-side daily draft store and the one-time local
-- progress import (PRD §5.1, §5.6). The draft row keeps a signed-in user's
-- in-progress attempt so a reload restores it from the database — never from
-- localStorage — and import_local_progress bridges Phase 1 device data into a
-- brand-new account atomically, without awarding anything (no XP, no
-- milestones, no challenges, no achievements).

begin;

-- One row per user: the current day's in-progress attempt. A draft whose
-- platform_day is not today is simply discarded on read (the day rolled
-- over), and the next day's upsert replaces the row — history is worthless
-- here, only the live attempt is.
create table if not exists public.daily_drafts (
  user_id text primary key
    references public."user" ("id") on delete cascade,
  platform_day date not null,
  draft jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists daily_drafts_day_idx
  on public.daily_drafts (platform_day);

-- Deny-by-default (PRD §7): no public policies; access only through the
-- server routes with the service-role client.
alter table public.daily_drafts enable row level security;

revoke all privileges on table public.daily_drafts
  from public, anon, authenticated;

-- The one-time import: TS (the route) zod-validates the device payload; this
-- function re-verifies eligibility atomically, re-checks every date against
-- the database's own Asia/Riyadh clock, writes the historical rows with
-- xp_awarded = 0, and recomputes the streak from the result days — the same
-- gaps-and-islands logic record_game_result runs on every submission, so the
-- imported days are real days from then on (founder decision 2026-11-29: no
-- special-casing; milestones resolve normally at the next submission).
create or replace function public.import_local_progress(
  p_user text,
  p_payload jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_record jsonb;
  v_day date;
  v_outcome text;
  v_mistakes integer;
  v_matrix jsonb;
  v_matrix_best integer;
  v_matrix_plays integer;
  v_imported integer := 0;
  v_matrix_imported boolean := false;
  v_best_streak integer;
  v_best_run integer;
  v_current_streak integer;
  v_last_day date;
begin
  if p_user is null or p_payload is null
    or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'INVALID_PAYLOAD: import payload must be a JSON object';
  end if;

  v_today := (now() at time zone 'Asia/Riyadh')::date;

  -- Eligibility (PRD §5.6: import into a fresh account only). Any existing
  -- progress — results, per-game progress, milestones, achievements, daily
  -- challenge credits, or a non-zero stats row — makes the import impossible.
  if exists (select 1 from public.game_results where user_id = p_user)
    or exists (select 1 from public.game_progress where user_id = p_user)
    or exists (select 1 from public.user_milestones where user_id = p_user)
    or exists (select 1 from public.user_achievements where user_id = p_user)
    or exists (
      select 1 from public.daily_challenge_completions where user_id = p_user
    )
    or exists (
      select 1 from public.user_stats
      where user_id = p_user
        and (total_xp <> 0 or xp_today <> 0
             or current_streak <> 0 or best_streak <> 0)
    ) then
    raise exception 'IMPORT_NOT_ELIGIBLE: the account already holds progress';
  end if;

  -- Historical daily rows: finished records only (the zod contract sends
  -- win/loss), one per day, inside the 90-day window ending today.
  if p_payload -> 'daily_records' is not null
    and jsonb_typeof(p_payload -> 'daily_records') = 'array' then
    for v_record in
      select * from jsonb_array_elements(p_payload -> 'daily_records')
    loop
      v_day := (v_record ->> 'platform_day')::date;
      v_outcome := coalesce(v_record ->> 'outcome', '');
      v_mistakes := (v_record ->> 'mistakes')::int;

      if v_day is null or v_day > v_today or v_day < v_today - 90 then
        raise exception
          'INVALID_PAYLOAD: daily record day % is outside the 90-day window',
          v_day;
      end if;
      if v_outcome not in ('win', 'loss') then
        raise exception
          'INVALID_PAYLOAD: daily record outcome must be win or loss';
      end if;
      if v_mistakes is null or v_mistakes < 0 or v_mistakes > 4 then
        raise exception
          'INVALID_PAYLOAD: daily record mistakes must be between 0 and 4';
      end if;

      insert into public.game_results
        (user_id, game, platform_day, mode, score, payload, xp_awarded)
      values (
        p_user,
        'daily_connections',
        v_day,
        null,
        0,
        jsonb_build_object(
          'outcome', v_outcome,
          'mistakes', v_mistakes,
          'elapsed_ms', v_record -> 'elapsed_ms'
        ),
        0
      );
      v_imported := v_imported + 1;
    end loop;
  end if;

  -- Matrix bests: personal history for the profile, never a leaderboard row —
  -- the boards read game_results, and the import writes none for matrix.
  v_matrix := p_payload -> 'matrix';
  if v_matrix is not null and jsonb_typeof(v_matrix) = 'object' then
    v_matrix_best := (v_matrix ->> 'best_level')::int;
    v_matrix_plays := (v_matrix ->> 'plays')::int;
    if v_matrix_best is not null and v_matrix_best >= 1
      and v_matrix_best <= 34
      and v_matrix_plays is not null and v_matrix_plays >= 1 then
      insert into public.game_progress
        (user_id, game, plays, solves, best_level, best_score, best_length, unlocked)
      values
        (p_user, 'matrix', v_matrix_plays, 0, v_matrix_best, v_matrix_best, 0, '{}'::jsonb)
      on conflict (user_id, game) do update set
        plays = excluded.plays,
        best_level = greatest(game_progress.best_level, excluded.best_level),
        best_score = greatest(game_progress.best_score, excluded.best_score),
        updated_at = now();
      v_matrix_imported := true;
    end if;
  end if;

  -- The streak recompute over the (now imported) result days: consecutive
  -- Riyadh days ending today or yesterday for the current streak, the longest
  -- run ever for the best, with the imported best streak never lowered.
  with days as (
    select distinct platform_day as d
    from public.game_results
    where user_id = p_user and platform_day <= v_today
  ),
  numbered as (
    select d, d - (row_number() over (order by d))::int as grp
    from days
  ),
  islands as (
    select min(d) as island_start, max(d) as island_end, count(*)::int as run_len
    from numbered
    group by grp
  )
  select
    coalesce((select max(run_len) from islands), 0),
    coalesce((
      select run_len from islands
      where v_today between island_start and island_end
         or v_today - 1 between island_start and island_end
      limit 1
    ), 0),
    (select max(d) from days)
  into v_best_run, v_current_streak, v_last_day;

  v_best_streak := greatest(
    coalesce((p_payload ->> 'best_streak')::int, 0),
    coalesce(v_best_run, 0)
  );

  insert into public.user_stats
    (user_id, total_xp, xp_today, xp_day, current_streak, best_streak, streak_last_day)
  values
    (p_user, 0, 0, null, v_current_streak, v_best_streak, v_last_day)
  on conflict (user_id) do update set
    current_streak = excluded.current_streak,
    best_streak = greatest(user_stats.best_streak, excluded.best_streak),
    streak_last_day = excluded.streak_last_day,
    updated_at = now();

  return jsonb_build_object(
    'imported_days', v_imported,
    'matrix_imported', v_matrix_imported,
    'streak', jsonb_build_object(
      'current', v_current_streak,
      'best', v_best_streak
    )
  );
end;
$$;

-- Least privilege (PRD §7): the route reaches the import only through the
-- service-role client; the API keys must never execute it.
revoke execute on function public.import_local_progress(text, jsonb)
  from public, anon, authenticated;
grant execute on function public.import_local_progress(text, jsonb)
  to service_role;

commit;
