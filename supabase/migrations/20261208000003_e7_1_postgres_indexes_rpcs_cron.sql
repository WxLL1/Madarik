-- Milestone E7.1: Postgres indexing, RPC scaling & retention cleanup.
-- Reconciles and hardens Git migrations with live production tuning:
-- - Drops 7 unused/redundant/bloated indexes (incl. JSONB INCLUDE on blitz_questions)
-- - Creates lean composite & partial covering indexes for blitz_runs, blitz_questions,
--   session, and verification expiry cleanups
-- - Adds get_user_solved_puzzle_ids(p_user, p_game) using `payload ? 'puzzle_id'`
-- - Rewrites draw_blitz_questions to eliminate 3x full-tier ORDER BY random() sorts
-- - Joins user/profiles after LIMIT 20 in get_leaderboard('speed_blitz')
-- - Adds LIMIT 3 + level-3 early exit to N-Back promotion checks
-- - Optimizes get_logic_catalog with a single hash-joined solved set
-- - Adds cleanup_expired_retention_rows() and schedules hourly pg_cron cleanup

-- ==========================================================================
-- 1. Drop unused/redundant indexes & create lean composite/partial indexes
-- ==========================================================================
drop index if exists public.game_progress_leaderboard_score_idx;
drop index if exists public.game_progress_leaderboard_level_idx;
drop index if exists public.game_progress_leaderboard_length_idx;
drop index if exists public.blitz_questions_serving_idx;
drop index if exists public.blitz_questions_approved_covering_idx;
drop index if exists public.game_results_game_day_idx;
drop index if exists public.daily_drafts_day_idx;

create index if not exists blitz_questions_approved_id_idx
  on public.blitz_questions (tier, id)
  where (status = 'approved'::text);

create index if not exists blitz_runs_user_started_idx
  on public.blitz_runs (user_id, started_at desc);

create index if not exists blitz_runs_user_week_closed_score_idx
  on public.blitz_runs (user_id, week_start, score desc)
  where (status = 'closed'::text);

create index if not exists blitz_runs_week_closed_rank_idx
  on public.blitz_runs (week_start, user_id, score desc, closed_at asc)
  where (status = 'closed'::text);

create index if not exists session_expires_at_idx
  on public."session" ("expiresAt");

create index if not exists verification_expires_at_idx
  on public.verification ("expiresAt");

-- ==========================================================================
-- 2. get_user_solved_puzzle_ids: avoids PostgREST 1,000-row cap & hits partial idx
-- ==========================================================================
create or replace function public.get_user_solved_puzzle_ids(
  p_user text,
  p_game text
)
returns table (puzzle_id text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  if p_game = 'logic_grid' then
    return query
    select distinct (gr.payload ->> 'puzzle_id')::text as puzzle_id
    from public.game_results gr
    where gr.user_id = p_user
      and gr.game = 'logic_grid'
      and gr.payload ? 'puzzle_id';
  elsif p_game = 'word_connections' then
    return query
    select distinct (gr.payload ->> 'puzzle_id')::text as puzzle_id
    from public.game_results gr
    where gr.user_id = p_user
      and gr.game = 'word_connections'
      and gr.score = 1
      and gr.payload ? 'puzzle_id';
  else
    raise exception 'INVALID_RESULT: unsupported puzzle game "%"', p_game;
  end if;
end;
$$;

revoke all on function public.get_user_solved_puzzle_ids(text, text)
  from public, anon, authenticated;
grant execute on function public.get_user_solved_puzzle_ids(text, text)
  to service_role;

-- ==========================================================================
-- 3. draw_blitz_questions: random pivot slices via (tier, id) without full-tier sort
-- ==========================================================================
create or replace function public.draw_blitz_questions(
  p_t1 integer,
  p_t2 integer,
  p_t3 integer
)
returns table (
  id bigint,
  tier smallint,
  payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier integer;
  v_lim integer;
  v_min_id bigint;
  v_max_id bigint;
  v_per_slice integer;
  v_tier_ids bigint[];
  v_fill_ids bigint[];
  v_all_ids bigint[] := array[]::bigint[];
begin
  if p_t1 is null or p_t2 is null or p_t3 is null
    or p_t1 < 0 or p_t2 < 0 or p_t3 < 0 then
    raise exception 'INVALID_PAYLOAD: tier limits must be non-negative integers';
  end if;

  if p_t1 + p_t2 + p_t3 > 160 then
    raise exception 'INVALID_PAYLOAD: total blitz draw cannot exceed 160 questions';
  end if;

  for v_tier, v_lim in
    values (1, p_t1), (2, p_t2), (3, p_t3)
  loop
    if v_lim <= 0 then
      continue;
    end if;

    select
      (
        select q.id
        from public.blitz_questions q
        where q.tier = v_tier and q.status = 'approved'
        order by q.id asc
        limit 1
      ),
      (
        select q.id
        from public.blitz_questions q
        where q.tier = v_tier and q.status = 'approved'
        order by q.id desc
        limit 1
      )
    into v_min_id, v_max_id;

    if v_min_id is null then
      continue;
    end if;

    v_per_slice := greatest(4, ceil(v_lim::numeric / 8.0)::int + 4);

    with pivots as materialized (
      select
        g.idx,
        v_min_id + floor(
          (case when g.idx > 0 then random() end)
          * (v_max_id - v_min_id + 1)::numeric
        )::bigint as pivot
      from generate_series(1, 8) as g(idx)
    ),
    sliced as (
      select distinct s.id
      from pivots p
      cross join lateral (
        select q.id
        from public.blitz_questions q
        where q.tier = v_tier
          and q.status = 'approved'
          and q.id >= p.pivot
        order by q.id asc
        limit v_per_slice
      ) s
    ),
    capped as (
      select s.id
      from sliced s
      order by random()
      limit v_lim
    )
    select coalesce(array_agg(c.id), array[]::bigint[])
    into v_tier_ids
    from capped c;

    if coalesce(array_length(v_tier_ids, 1), 0) < v_lim then
      select coalesce(array_agg(f.id), array[]::bigint[])
      into v_fill_ids
      from (
        select q.id
        from public.blitz_questions q
        where q.tier = v_tier
          and q.status = 'approved'
          and not (q.id = any(v_tier_ids))
        order by q.id asc
        limit (v_lim - coalesce(array_length(v_tier_ids, 1), 0))
      ) f;

      v_tier_ids := v_tier_ids || v_fill_ids;
    end if;

    v_all_ids := v_all_ids || v_tier_ids;
  end loop;

  if coalesce(array_length(v_all_ids, 1), 0) = 0 then
    return;
  end if;

  return query
  select q.id, q.tier, q.payload
  from public.blitz_questions q
  where q.id = any(v_all_ids)
  order by q.tier asc, random();
end;
$$;

revoke all on function public.draw_blitz_questions(integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.draw_blitz_questions(integer, integer, integer)
  to service_role;

-- ==========================================================================
-- 4. get_leaderboard: join user & profiles AFTER LIMIT 20 across all boards
-- ==========================================================================
create or replace function public.get_leaderboard(
  p_game text,
  p_category text,
  p_week_start date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_rows jsonb;
begin
  if p_game not in ('speed_blitz', 'weekly_xp', 'xp') then
    raise exception 'INVALID_RESULT: game "%" has no leaderboard', p_game;
  end if;

  v_today := (now() at time zone 'Asia/Riyadh')::date;

  case p_game
    when 'speed_blitz' then
      if p_category is not null then
        raise exception 'INVALID_RESULT: game "speed_blitz" takes no category';
      end if;
      if p_week_start is distinct from v_today - extract(dow from v_today)::int then
        raise exception 'INVALID_RESULT: week_start must be the current Asia/Riyadh week start';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc, x."userId" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select
          best.user_id as "userId",
          coalesce(pr.display_name, u.name) as "displayName",
          best.value,
          best."achievedAt"
        from (
          select
            best_inner.user_id,
            best_inner.value,
            best_inner."achievedAt"
          from (
            select distinct on (b.user_id)
              b.user_id,
              b.score as value,
              b.closed_at as "achievedAt"
            from public.blitz_runs b
            where b.week_start = p_week_start
              and b.status = 'closed'
            order by b.user_id, b.score desc, b.closed_at asc
          ) best_inner
          order by best_inner.value desc, best_inner."achievedAt" asc, best_inner.user_id asc
          limit 20
        ) best
        join public."user" u on u.id = best.user_id
        left join public.profiles pr on pr.id = best.user_id
      ) x;

    when 'weekly_xp' then
      if p_category is not null then
        raise exception 'INVALID_RESULT: game "weekly_xp" takes no category';
      end if;
      if p_week_start is distinct from v_today - extract(dow from v_today)::int then
        raise exception 'INVALID_RESULT: week_start must be the current Asia/Riyadh week start';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc, x."userId" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select
          top.user_id as "userId",
          coalesce(pr.display_name, u.name) as "displayName",
          top.value,
          top."achievedAt"
        from (
          select
            us.user_id,
            us.xp_week as value,
            us.weekly_xp_updated_at as "achievedAt"
          from public.user_stats us
          where us.xp_week_start = p_week_start
            and us.xp_week > 0
          order by us.xp_week desc, us.weekly_xp_updated_at asc, us.user_id asc
          limit 20
        ) top
        join public."user" u on u.id = top.user_id
        left join public.profiles pr on pr.id = top.user_id
      ) x;

    when 'xp' then
      if p_category is not null then
        raise exception 'INVALID_RESULT: game "xp" takes no category';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc, x."userId" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select
          top.user_id as "userId",
          coalesce(pr.display_name, u.name) as "displayName",
          top.value,
          top."achievedAt"
        from (
          select
            us.user_id,
            us.total_xp as value,
            us.xp_updated_at as "achievedAt"
          from public.user_stats us
          where us.total_xp > 0
          order by us.total_xp desc, us.xp_updated_at asc, us.user_id asc
          limit 20
        ) top
        join public."user" u on u.id = top.user_id
        left join public.profiles pr on pr.id = top.user_id
      ) x;

    else
      raise exception 'INVALID_RESULT: game "%" has no leaderboard', p_game;
  end case;

  return v_rows;
end;
$$;

revoke all on function public.get_leaderboard(text, text, date)
  from public, anon, authenticated;
grant execute on function public.get_leaderboard(text, text, date)
  to service_role;

-- ==========================================================================
-- 5. get_nback_state: early exit at level 3 + LIMIT 3 scan cap
-- ==========================================================================
create or replace function public.get_nback_state(
  p_user_id text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_progress jsonb;
  v_unlocked_level integer := 2;
  v_qualifying integer := 0;
begin
  if p_user_id is null or length(p_user_id) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user_id is required';
  end if;

  select to_jsonb(p)
  into v_progress
  from (
    select gp.plays, gp.best_score, gp.unlocked
    from public.game_progress gp
    where gp.user_id = p_user_id
      and gp.game = 'n_back'
    limit 1
  ) p;

  if v_progress is not null
    and (v_progress -> 'unlocked' ->> 'level') ~ '^[0-9]+$' then
    v_unlocked_level := (v_progress -> 'unlocked' ->> 'level')::int;
  end if;

  if v_unlocked_level >= 3 then
    v_qualifying := 3;
  else
    select coalesce(count(*)::int, 0)
    into v_qualifying
    from (
      select 1
      from public.game_results gr
      where gr.user_id = p_user_id
        and gr.game = 'n_back'
        and gr.mode = '2'
        and (gr.payload ->> 'decisions') ~ '^[0-9]+$'
        and (gr.payload ->> 'decisions')::bigint >= 10
        and (
          (
            gr.payload ? 'accuracy'
            and (gr.payload ->> 'accuracy') ~ '^-?[0-9]+(\.[0-9]+)?$'
            and (gr.payload ->> 'accuracy')::numeric >= 80
            and (gr.payload ->> 'accuracy')::numeric <= 100
          )
          or (
            not (gr.payload ? 'accuracy')
            and (gr.payload ->> 'correct') ~ '^[0-9]+$'
            and (gr.payload ->> 'correct')::bigint <= (gr.payload ->> 'decisions')::bigint
            and round(
              ((gr.payload ->> 'correct')::numeric * 10000)
              / (gr.payload ->> 'decisions')::numeric
            ) / 100 >= 80
          )
        )
      limit 3
    ) qualifying_nback;
  end if;

  return jsonb_build_object(
    'progress_row', v_progress,
    'qualifying_two_back_sessions', coalesce(v_qualifying, 0)
  );
end;
$$;

revoke all on function public.get_nback_state(text)
  from public, anon, authenticated;
grant execute on function public.get_nback_state(text)
  to service_role;

-- ==========================================================================
-- 6. record_game_result: add LIMIT 3 to N-Back promotion check
-- ==========================================================================
create or replace function public.record_game_result(
  p_user text,
  p_game text,
  p_platform_day date,
  p_mode text,
  p_payload jsonb,
  p_score integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_today date;
  v_current_week_start date;
  v_result_week_start date;
  v_facts jsonb;
  v_base_xp integer;
  v_awarded integer;
  v_call_xp integer := 0;
  v_score integer;
  v_result_id bigint;
  v_total_xp integer;
  v_xp_day date;
  v_xp_today integer;
  v_xp_week_start date;
  v_xp_week integer;
  v_weekly_xp_updated_at timestamptz;
  v_day_xp_used integer := 0;
  v_update_xp_day boolean := true;
  v_stored_best_streak integer := 0;
  v_persisted_best_streak integer := 0;
  v_current_streak integer;
  v_best_streak integer;
  v_prev_earned_streak integer := 0;
  v_earned_streak integer := 0;
  v_last_day date;
  v_prev_last_day date;
  v_freezes_available integer := 0;
  v_pre_insert_freezes integer := 0;
  v_frozen_days date[] := '{}'::date[];
  v_freeze_used boolean := false;
  v_gap_day date;
  v_new_milestones jsonb := '[]'::jsonb;
  v_milestone_days integer;
  v_milestone_xp integer;
  v_milestone_award integer;
  v_challenge_credited boolean := false;
  v_challenge_award integer;
  v_challenge_qualifies boolean := false;
  v_new_achievements jsonb := '[]'::jsonb;
  v_mistakes integer;
  v_stages_passed integer;
  v_best_level integer;
  v_levels_completed integer;
  v_best_length integer;
  v_puzzle_id bigint;
  v_word_puzzle_id_text text;
  v_word_puzzle_id uuid;
  v_already_solved boolean := false;
  v_already_attempted boolean := false;
  v_challenge_nonce text;
  v_nonce_uuid uuid;
  v_logic_xp integer;
  v_correct integer;
  v_decisions integer;
  v_accuracy numeric;
  v_max_combo integer;
  v_blitz_correct integer;
  v_blitz_wrong integer;
  v_s4 integer;
  v_s6 integer;
  v_nlevel integer;
  v_qualifying integer;
  v_solves_inc integer := 0;
  v_unlocked jsonb;
  v_gp_plays integer := 0;
  v_gp_solves integer := 0;
  v_gp_best_level integer := 0;
  v_gp_best_length integer := 0;
  v_dow integer;
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  if p_game is null or p_game not in (
    'daily_puzzle', 'word_connections', 'matrix', 'sudoku',
    'logic_grid', 'n_back', 'reverse_recall', 'speed_blitz'
  ) then
    raise exception 'INVALID_RESULT: unknown game "%"', p_game;
  end if;

  v_today := (now() at time zone 'Asia/Riyadh')::date;
  v_current_week_start := v_today - extract(dow from v_today)::int;
  v_result_week_start := p_platform_day - extract(dow from p_platform_day)::int;

  if p_game = 'speed_blitz' then
    if p_platform_day is null or p_platform_day < v_today - 1 or p_platform_day > v_today then
      raise exception 'INVALID_RESULT: platform_day must be the run Asia/Riyadh day';
    end if;
  elsif p_platform_day is distinct from v_today then
    raise exception 'INVALID_RESULT: platform_day must be the current Asia/Riyadh day';
  end if;

  v_facts := coalesce(p_payload, '{}'::jsonb);
  if jsonb_typeof(v_facts) <> 'object' then
    raise exception 'INVALID_PAYLOAD: payload must be a JSON object';
  end if;

  if p_game = 'sudoku' then
    if coalesce(p_mode, '') not in ('4', '6', '9') then
      raise exception 'INVALID_RESULT: sudoku mode must be 4, 6, or 9';
    end if;
  elsif p_game = 'logic_grid' then
    if coalesce(p_mode, '') not in ('3', '4') then
      raise exception 'INVALID_RESULT: logic_grid mode must be 3 or 4';
    end if;
  elsif p_game = 'n_back' then
    if coalesce(p_mode, '') not in ('2', '3') then
      raise exception 'INVALID_RESULT: n_back mode must be 2 or 3';
    end if;
  elsif p_mode is not null then
    raise exception 'INVALID_RESULT: game "%" takes no mode', p_game;
  end if;

  insert into public.user_stats (user_id) values (p_user)
  on conflict (user_id) do nothing;

  select
    total_xp,
    xp_day,
    xp_today,
    best_streak,
    freezes_available,
    frozen_days,
    xp_week_start,
    xp_week,
    weekly_xp_updated_at
  into
    v_total_xp,
    v_xp_day,
    v_xp_today,
    v_stored_best_streak,
    v_freezes_available,
    v_frozen_days,
    v_xp_week_start,
    v_xp_week,
    v_weekly_xp_updated_at
  from public.user_stats
  where user_id = p_user
  for update;

  v_freezes_available := greatest(0, least(2, coalesce(v_freezes_available, 0)));
  v_pre_insert_freezes := v_freezes_available;
  v_frozen_days := coalesce(v_frozen_days, '{}'::date[]);

  if v_xp_day is null or v_xp_day < p_platform_day then
    v_day_xp_used := 0;
    v_update_xp_day := true;
  elsif v_xp_day = p_platform_day then
    v_day_xp_used := v_xp_today;
    v_update_xp_day := true;
  else
    v_update_xp_day := false;
    select coalesce(sum(gr.xp_awarded), 0)::int
    into v_day_xp_used
    from public.game_results gr
    where gr.user_id = p_user
      and gr.platform_day = p_platform_day;
  end if;

  if p_game = 'daily_puzzle' then
    if coalesce(v_facts ->> 'outcome', '') not in ('win', 'loss') then
      raise exception 'INVALID_PAYLOAD: daily outcome must be "win" or "loss"';
    end if;
    if jsonb_typeof(v_facts -> 'stages_passed') is distinct from 'number'
      or (v_facts ->> 'stages_passed') !~ '^[0-9]{1,2}$'
      or jsonb_typeof(v_facts -> 'total_mistakes') is distinct from 'number'
      or (v_facts ->> 'total_mistakes') !~ '^[0-9]{1,6}$'
      or jsonb_typeof(v_facts -> 'stages') is distinct from 'array'
      or jsonb_array_length(v_facts -> 'stages') <> 6 then
      raise exception 'INVALID_PAYLOAD: daily_puzzle facts are incomplete';
    end if;
    v_stages_passed := (v_facts ->> 'stages_passed')::int;
    v_mistakes := (v_facts ->> 'total_mistakes')::int;
    if v_stages_passed < 0 or v_stages_passed > 6 or v_mistakes < 0 then
      raise exception 'INVALID_PAYLOAD: daily_puzzle counters are out of range';
    end if;
    if (v_facts ->> 'outcome' = 'win' and v_stages_passed <> 6)
      or (v_facts ->> 'outcome' = 'loss' and v_stages_passed = 6) then
      raise exception 'INVALID_PAYLOAD: daily_puzzle outcome does not match stages_passed';
    end if;

    if exists (
      select 1 from public.game_results
      where user_id = p_user
        and game = 'daily_puzzle'
        and platform_day = p_platform_day
    ) then
      raise exception 'DAILY_RESULT_EXISTS: the daily puzzle already has a result for %',
        p_platform_day;
    end if;

    v_base_xp := 20 + (25 * v_stages_passed)
      + (case when v_stages_passed = 6 then 30 else 0 end);
    v_score := v_stages_passed;
    v_solves_inc := case when v_score = 6 then 1 else 0 end;

  elsif p_game = 'word_connections' then
    if jsonb_typeof(v_facts -> 'puzzle_id') is distinct from 'string' then
      raise exception 'INVALID_PAYLOAD: word_connections puzzle_id must be a UUID string';
    end if;
    v_word_puzzle_id_text := v_facts ->> 'puzzle_id';
    begin
      v_word_puzzle_id := v_word_puzzle_id_text::uuid;
    exception
      when invalid_text_representation then
        raise exception 'INVALID_PAYLOAD: word_connections puzzle_id must be a valid UUID';
    end;
    v_word_puzzle_id_text := v_word_puzzle_id::text;

    if not exists (
      select 1 from public.puzzles
      where id = v_word_puzzle_id
        and type = 'word_connections'
        and status = 'approved'
        and (usage = 'bank' or (usage = 'daily' and publish_date < p_platform_day))
    ) then
      raise exception 'INVALID_RESULT: word_connections puzzle % is not available',
        v_word_puzzle_id;
    end if;
    if coalesce(v_facts ->> 'outcome', '') not in ('win', 'loss') then
      raise exception 'INVALID_PAYLOAD: word_connections outcome must be "win" or "loss"';
    end if;
    if jsonb_typeof(v_facts -> 'mistakes') is distinct from 'number'
      or (v_facts ->> 'mistakes') !~ '^[0-9]{1,2}$' then
      raise exception 'INVALID_PAYLOAD: word_connections mistakes must be a number';
    end if;
    v_mistakes := (v_facts ->> 'mistakes')::int;
    if v_mistakes < 0 or v_mistakes > 4 then
      raise exception 'INVALID_PAYLOAD: word_connections mistakes must be between 0 and 4';
    end if;

    select
      exists (
        select 1 from public.game_results gr
        where gr.user_id = p_user
          and gr.game = 'word_connections'
          and gr.payload ? 'puzzle_id'
          and (gr.payload ->> 'puzzle_id') = v_word_puzzle_id_text
          and gr.score = 1
      ),
      exists (
        select 1 from public.game_results gr
        where gr.user_id = p_user
          and gr.game = 'word_connections'
          and gr.payload ? 'puzzle_id'
          and (gr.payload ->> 'puzzle_id') = v_word_puzzle_id_text
      )
    into v_already_solved, v_already_attempted;

    if v_facts ->> 'outcome' = 'win' then
      v_score := 1;
      if v_already_solved then
        v_base_xp := 0;
        v_solves_inc := 0;
      else
        v_base_xp := greatest(40, 100 - 10 * v_mistakes);
        v_solves_inc := 1;
      end if;
    else
      v_score := 0;
      v_solves_inc := 0;
      if v_already_attempted then
        v_base_xp := 0;
      else
        v_base_xp := 20;
      end if;
    end if;

  elsif p_game = 'matrix' then
    if jsonb_typeof(v_facts -> 'best_level') is distinct from 'number'
      or (v_facts ->> 'best_level') !~ '^[0-9]{1,3}$' then
      raise exception 'INVALID_PAYLOAD: matrix best_level must be an integer between 1 and 34';
    end if;
    v_best_level := (v_facts ->> 'best_level')::int;
    if v_best_level < 1 or v_best_level > 34 then
      raise exception 'INVALID_PAYLOAD: matrix best_level must be between 1 and 34';
    end if;
    v_base_xp := 10 * v_best_level;
    v_score := v_best_level;

  elsif p_game = 'sudoku' then
    if v_facts ? 'challenge_nonce' then
      if v_facts ? 'puzzle_id' then
        raise exception 'INVALID_PAYLOAD: sudoku payload cannot mix challenge_nonce and puzzle_id';
      end if;
      if jsonb_typeof(v_facts -> 'challenge_nonce') is distinct from 'string' then
        raise exception 'INVALID_PAYLOAD: sudoku challenge_nonce must be a UUID string';
      end if;
      v_challenge_nonce := v_facts ->> 'challenge_nonce';
      if v_challenge_nonce !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'INVALID_PAYLOAD: sudoku challenge_nonce must be a valid UUID';
      end if;
      begin
        v_nonce_uuid := v_challenge_nonce::uuid;
      exception
        when invalid_text_representation then
          raise exception 'INVALID_PAYLOAD: sudoku challenge_nonce must be a valid UUID';
      end;
      v_challenge_nonce := v_nonce_uuid::text;
      v_facts := jsonb_build_object('challenge_nonce', v_challenge_nonce);

      if exists (
        select 1 from public.game_results
        where user_id = p_user
          and game = 'sudoku'
          and payload ? 'challenge_nonce'
          and (payload ->> 'challenge_nonce') = v_challenge_nonce
      ) then
        raise exception 'SUDOKU_ALREADY_SUBMITTED: sudoku challenge % was already submitted',
          v_challenge_nonce;
      end if;
    elsif v_facts ? 'puzzle_id' then
      if jsonb_typeof(v_facts -> 'puzzle_id') is distinct from 'number'
        or (v_facts ->> 'puzzle_id') !~ '^[0-9]{1,12}$' then
        raise exception 'INVALID_PAYLOAD: sudoku puzzle_id must be a number';
      end if;
      v_puzzle_id := (v_facts ->> 'puzzle_id')::bigint;
      if not exists (
        select 1 from public.sudoku_puzzles
        where id = v_puzzle_id and status = 'approved' and size = p_mode::int
      ) then
        raise exception 'INVALID_RESULT: sudoku puzzle % is not an approved %x% puzzle',
          v_puzzle_id, p_mode, p_mode;
      end if;
    else
      raise exception 'INVALID_PAYLOAD: sudoku payload requires challenge_nonce or puzzle_id';
    end if;

    select
      coalesce(sum(case when mode = '4' then 1 else 0 end), 0),
      coalesce(sum(case when mode = '6' then 1 else 0 end), 0)
    into v_s4, v_s6
    from public.game_results
    where user_id = p_user and game = 'sudoku';

    if p_mode = '6' and v_s4 < 3 then
      raise exception 'ADAPTIVE_LOCKED: 6x6 opens after 3 solved 4x4 puzzles';
    end if;
    if p_mode = '9' and v_s6 < 3 then
      raise exception 'ADAPTIVE_LOCKED: 9x9 opens after 3 solved 6x6 puzzles';
    end if;

    v_base_xp := case p_mode when '4' then 40 when '6' then 80 else 150 end;
    v_score := 0;
    v_solves_inc := 1;

  elsif p_game = 'logic_grid' then
    if jsonb_typeof(v_facts -> 'puzzle_id') is distinct from 'number'
      or (v_facts ->> 'puzzle_id') !~ '^[0-9]{1,12}$' then
      raise exception 'INVALID_PAYLOAD: logic puzzle_id must be a number';
    end if;
    v_puzzle_id := (v_facts ->> 'puzzle_id')::bigint;
    select xp_reward into v_logic_xp
    from public.logic_puzzles
    where id = v_puzzle_id and status = 'approved' and size = p_mode::int;
    if not found or v_logic_xp is null or v_logic_xp < 1 then
      raise exception 'INVALID_RESULT: logic puzzle % is not an approved puzzle',
        v_puzzle_id;
    end if;

    if exists (
      select 1 from public.game_results gr
      where gr.user_id = p_user
        and gr.game = 'logic_grid'
        and gr.payload ? 'puzzle_id'
        and (gr.payload ->> 'puzzle_id') = v_puzzle_id::text
    ) then
      v_base_xp := 0;
      v_solves_inc := 0;
    else
      v_base_xp := v_logic_xp;
      v_solves_inc := 1;
    end if;
    v_score := 0;

  elsif p_game = 'n_back' then
    if jsonb_typeof(v_facts -> 'correct') is distinct from 'number'
      or (v_facts ->> 'correct') !~ '^[0-9]{1,3}$'
      or jsonb_typeof(v_facts -> 'decisions') is distinct from 'number'
      or (v_facts ->> 'decisions') !~ '^[0-9]{1,3}$' then
      raise exception 'INVALID_PAYLOAD: n_back correct and decisions must be numbers';
    end if;
    v_correct := (v_facts ->> 'correct')::int;
    v_decisions := (v_facts ->> 'decisions')::int;
    if v_correct < 0 or v_decisions < 1 or v_decisions > 24 or v_correct > v_decisions then
      raise exception 'INVALID_PAYLOAD: n_back responses are inconsistent';
    end if;

    select coalesce((unlocked ->> 'level')::int, 2) into v_nlevel
    from public.game_progress
    where user_id = p_user and game = 'n_back';
    v_nlevel := coalesce(v_nlevel, 2);
    if p_mode::int > v_nlevel then
      raise exception 'ADAPTIVE_LOCKED: N-Back % is not unlocked yet', p_mode;
    end if;

    v_accuracy := round(v_correct::numeric * 100 / v_decisions, 2);
    v_base_xp := case
      when v_decisions >= 10 then least(150, 5 * v_correct) + 25
      else 0
    end;
    v_score := round(v_accuracy)::int;
    v_facts := jsonb_set(v_facts, '{accuracy}', to_jsonb(v_accuracy));

  elsif p_game = 'reverse_recall' then
    if jsonb_typeof(v_facts -> 'levels_completed') is distinct from 'number'
      or (v_facts ->> 'levels_completed') !~ '^[0-9]{1,2}$'
      or jsonb_typeof(v_facts -> 'best_length') is distinct from 'number'
      or (v_facts ->> 'best_length') !~ '^[0-9]{1,2}$' then
      raise exception 'INVALID_PAYLOAD: reverse recall facts must be numbers';
    end if;
    v_levels_completed := (v_facts ->> 'levels_completed')::int;
    v_best_length := (v_facts ->> 'best_length')::int;
    if v_levels_completed < 0
      or v_levels_completed > 6
      or v_best_length < 3
      or v_best_length > 9
      or v_best_length <> v_levels_completed + 3 then
      raise exception 'INVALID_PAYLOAD: reverse recall facts are inconsistent';
    end if;
    v_base_xp := case
      when v_levels_completed >= 1 then 10 * v_levels_completed + 50
      else 0
    end;
    v_score := v_best_length;

  else
    if p_score is null or p_score < 0 then
      raise exception 'INVALID_RESULT: blitz score must be a non-negative integer';
    end if;
    if jsonb_typeof(v_facts -> 'max_combo') is distinct from 'number'
      or (v_facts ->> 'max_combo') !~ '^[0-9]{1,6}$'
      or jsonb_typeof(v_facts -> 'correct') is distinct from 'number'
      or (v_facts ->> 'correct') !~ '^[0-9]{1,6}$'
      or jsonb_typeof(v_facts -> 'wrong') is distinct from 'number'
      or (v_facts ->> 'wrong') !~ '^[0-9]{1,6}$' then
      raise exception 'INVALID_PAYLOAD: blitz counters must be numbers';
    end if;
    v_max_combo := (v_facts ->> 'max_combo')::int;
    v_blitz_correct := (v_facts ->> 'correct')::int;
    v_blitz_wrong := (v_facts ->> 'wrong')::int;
    if v_max_combo < 0 or v_blitz_correct < 0 or v_blitz_wrong < 0 then
      raise exception 'INVALID_PAYLOAD: blitz counters cannot be negative';
    end if;
    v_base_xp := case
      when p_score = 0 then 0
      else 15 + round(p_score / 3.0)::int
        + (case when v_max_combo >= 10 then 25 else 0 end)
    end;
    v_score := p_score;
  end if;

  select max(gr.platform_day)
  into v_prev_last_day
  from public.game_results gr
  where gr.user_id = p_user
    and gr.platform_day <= p_platform_day;

  with gameplay_days as (
    select distinct platform_day as d
    from public.game_results
    where user_id = p_user
      and platform_day <= v_today
      and source = 'gameplay'
  ),
  freeze_bridges as (
    select f as d
    from unnest(v_frozen_days) as f
    where f <= v_today
      and not exists (select 1 from gameplay_days gd where gd.d = f)
  ),
  timeline as (
    select d, true as is_played from gameplay_days
    union all
    select d, false as is_played from freeze_bridges
  ),
  numbered as (
    select d, is_played, d - (row_number() over (order by d))::int as grp
    from timeline
  ),
  islands as (
    select
      min(d) as island_start,
      max(d) as island_end,
      count(*) filter (where is_played)::int as run_len
    from numbered
    group by grp
  )
  select coalesce((
    select run_len from islands
    where v_today between island_start and island_end
       or v_today - 1 between island_start and island_end
       or (v_pre_insert_freezes > 0 and v_today - 2 between island_start and island_end)
    limit 1
  ), 0)
  into v_prev_earned_streak;

  if v_prev_last_day is not null
    and p_platform_day = v_prev_last_day + 2 then
    v_gap_day := v_prev_last_day + 1;
    if v_freezes_available > 0 and not (v_gap_day = any(v_frozen_days)) then
      v_freeze_used := true;
      v_freezes_available := v_freezes_available - 1;
      v_frozen_days := array_append(v_frozen_days, v_gap_day);
    end if;
  end if;

  v_awarded := greatest(0, least(v_base_xp, 1000 - v_day_xp_used));
  v_day_xp_used := v_day_xp_used + v_awarded;
  v_call_xp := v_call_xp + v_awarded;

  begin
    insert into public.game_results
      (user_id, game, platform_day, mode, score, payload, xp_awarded, source)
    values
      (p_user, p_game, p_platform_day, p_mode, v_score, v_facts, v_awarded, 'gameplay')
    returning id into v_result_id;
  exception
    when unique_violation then
      if p_game = 'sudoku' and v_facts ? 'challenge_nonce' then
        raise exception 'SUDOKU_ALREADY_SUBMITTED: sudoku challenge % was already submitted',
          v_facts ->> 'challenge_nonce';
      elsif p_game = 'daily_puzzle' then
        raise exception 'DAILY_RESULT_EXISTS: the daily puzzle already has a result for %',
          p_platform_day;
      end if;
      raise;
  end;

  if p_game = 'daily_puzzle' then
    delete from public.daily_drafts
    where user_id = p_user
      and platform_day = p_platform_day;
  end if;

  if p_game = 'sudoku' then
    v_unlocked := jsonb_build_object(
      '6', (v_s4 + (case when p_mode = '4' then 1 else 0 end)) >= 3,
      '9', (v_s6 + (case when p_mode = '6' then 1 else 0 end)) >= 3
    );
  elsif p_game = 'n_back' then
    if p_mode = '2' and v_nlevel = 2 and v_decisions >= 10 and v_accuracy >= 80 then
      select coalesce(count(*)::int, 0)
      into v_qualifying
      from (
        select 1
        from public.game_results
        where user_id = p_user
          and game = 'n_back'
          and mode = '2'
          and (payload ->> 'decisions') ~ '^[0-9]+$'
          and (payload ->> 'decisions')::int >= 10
          and (payload ->> 'accuracy')::numeric >= 80
        limit 3
      ) qualifying_nback;
      if v_qualifying >= 3 then
        v_nlevel := 3;
      end if;
    end if;
    v_unlocked := jsonb_build_object('level', v_nlevel);
  else
    v_unlocked := '{}'::jsonb;
  end if;

  insert into public.game_progress as gp
    (user_id, game, plays, solves, best_level, best_score, best_length, unlocked)
  values (
    p_user,
    p_game,
    1,
    v_solves_inc,
    case when p_game = 'matrix' then v_score else 0 end,
    case when p_game in ('n_back', 'speed_blitz', 'daily_puzzle') then v_score else 0 end,
    case when p_game = 'reverse_recall' then v_score else 0 end,
    v_unlocked
  )
  on conflict (user_id, game) do update set
    plays = gp.plays + 1,
    solves = gp.solves + excluded.solves,
    best_level = greatest(gp.best_level, excluded.best_level),
    best_score = greatest(gp.best_score, excluded.best_score),
    best_length = greatest(gp.best_length, excluded.best_length),
    unlocked = excluded.unlocked,
    updated_at = now()
  returning gp.plays, gp.solves, gp.best_level, gp.best_length
  into v_gp_plays, v_gp_solves, v_gp_best_level, v_gp_best_length;

  with days as (
    select distinct platform_day as d
    from public.game_results
    where user_id = p_user and platform_day <= v_today
  ),
  freeze_bridges as (
    select f as d
    from unnest(v_frozen_days) as f
    where f <= v_today
      and not exists (select 1 from days d2 where d2.d = f)
  ),
  timeline as (
    select d, true as is_played from days
    union all
    select d, false as is_played from freeze_bridges
  ),
  numbered as (
    select d, is_played, d - (row_number() over (order by d))::int as grp
    from timeline
  ),
  islands as (
    select
      min(d) as island_start,
      max(d) as island_end,
      count(*) filter (where is_played)::int as run_len
    from numbered
    group by grp
  )
  select
    coalesce((select max(run_len) from islands), 0),
    coalesce((
      select run_len from islands
      where v_today between island_start and island_end
         or v_today - 1 between island_start and island_end
         or (v_freezes_available > 0 and v_today - 2 between island_start and island_end)
      limit 1
    ), 0),
    (select max(d) from days)
  into v_best_streak, v_current_streak, v_last_day;

  with gameplay_days as (
    select distinct platform_day as d
    from public.game_results
    where user_id = p_user
      and platform_day <= v_today
      and source = 'gameplay'
  ),
  freeze_bridges as (
    select f as d
    from unnest(v_frozen_days) as f
    where f <= v_today
      and not exists (select 1 from gameplay_days gd where gd.d = f)
  ),
  timeline as (
    select d, true as is_played from gameplay_days
    union all
    select d, false as is_played from freeze_bridges
  ),
  numbered as (
    select d, is_played, d - (row_number() over (order by d))::int as grp
    from timeline
  ),
  islands as (
    select
      min(d) as island_start,
      max(d) as island_end,
      count(*) filter (where is_played)::int as run_len
    from numbered
    group by grp
  )
  select coalesce((
    select run_len from islands
    where v_today between island_start and island_end
       or v_today - 1 between island_start and island_end
       or (v_freezes_available > 0 and v_today - 2 between island_start and island_end)
    limit 1
  ), 0)
  into v_earned_streak;

  if v_earned_streak > v_prev_earned_streak
    and (v_earned_streak / 7) > (v_prev_earned_streak / 7) then
    v_freezes_available := least(2, v_freezes_available + 1);
  end if;

  v_dow := extract(dow from p_platform_day)::int;
  v_challenge_qualifies := case v_dow
    when 0 then
      (p_game = 'sudoku')
      or (p_game = 'word_connections' and (v_facts ->> 'outcome') = 'win')
    when 1 then
      (p_game = 'n_back' and v_decisions >= 10 and v_accuracy >= 80)
      or (p_game = 'matrix' and v_score >= 3)
    when 2 then
      (p_game = 'matrix' and v_score >= 3)
      or (p_game = 'word_connections' and (v_facts ->> 'outcome') = 'win')
    when 3 then
      (p_game = 'reverse_recall' and v_score >= 5)
      or (p_game = 'sudoku')
    when 4 then
      (p_game = 'logic_grid')
      or (p_game = 'n_back' and v_decisions >= 10 and v_accuracy >= 80)
    when 5 then
      (p_game = 'speed_blitz' and v_score >= 30)
      or (p_game = 'reverse_recall' and v_score >= 5)
    else
      (p_game = 'daily_puzzle')
      or (p_game = 'speed_blitz' and v_score >= 30)
  end;

  if v_challenge_qualifies then
    v_challenge_award := greatest(0, least(50, 1000 - v_day_xp_used));
    insert into public.daily_challenge_completions (user_id, challenge_date, bonus_xp)
    values (p_user, p_platform_day, v_challenge_award)
    on conflict (user_id, challenge_date) do nothing;

    if found then
      v_challenge_credited := true;
      v_day_xp_used := v_day_xp_used + v_challenge_award;
      v_call_xp := v_call_xp + v_challenge_award;
    end if;
  end if;

  for v_milestone_days, v_milestone_xp in
    select days, xp from (values (3, 25), (7, 50), (14, 100), (30, 200)) as m(days, xp)
  loop
    if v_earned_streak >= v_milestone_days then
      v_milestone_award := greatest(0, least(v_milestone_xp, 1000 - v_day_xp_used));
      insert into public.user_milestones (user_id, milestone, xp_awarded)
      values (p_user, v_milestone_days::text, v_milestone_award)
      on conflict (user_id, milestone) do nothing;

      if found then
        v_new_milestones := v_new_milestones || to_jsonb(v_milestone_days);
        v_day_xp_used := v_day_xp_used + v_milestone_award;
        v_call_xp := v_call_xp + v_milestone_award;
      end if;
    end if;
  end loop;

  insert into public.user_achievements (user_id, achievement_key)
  values (p_user, 'first_result')
  on conflict (user_id, achievement_key) do nothing;
  if found then
    v_new_achievements := v_new_achievements || to_jsonb('first_result'::text);
  end if;

  if v_current_streak >= 3 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'streak_3')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('streak_3'::text);
    end if;
  end if;

  if v_current_streak >= 7 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'streak_7')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('streak_7'::text);
    end if;
  end if;

  if v_current_streak >= 14 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'streak_14')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('streak_14'::text);
    end if;
  end if;

  if v_current_streak >= 30 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'streak_30')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('streak_30'::text);
    end if;
  end if;

  if p_game = 'matrix' then
    if v_gp_best_level >= 5 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'matrix_level_5')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('matrix_level_5'::text);
      end if;
    end if;

    if v_gp_best_level >= 10 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'matrix_level_10')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('matrix_level_10'::text);
      end if;
    end if;
  end if;

  if p_game = 'daily_puzzle' then
    if v_stages_passed = 6 and v_mistakes = 0 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'daily_perfect')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('daily_perfect'::text);
      end if;
    end if;

    if v_gp_plays >= 5 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'daily_complete_5')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('daily_complete_5'::text);
      end if;
    end if;
  end if;

  if p_game = 'word_connections' then
    if v_gp_solves >= 1 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'word_first_solve')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('word_first_solve'::text);
      end if;
    end if;

    if v_gp_solves >= 10 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'word_solves_10')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('word_solves_10'::text);
      end if;
    end if;

    if (v_facts ->> 'outcome') = 'win' and v_mistakes = 0 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'word_flawless')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('word_flawless'::text);
      end if;
    end if;
  end if;

  if p_game = 'sudoku' and p_mode in ('6', '9') then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'sudoku_6x6')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('sudoku_6x6'::text);
    end if;
  end if;

  if p_game = 'sudoku' and p_mode = '9' then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'sudoku_9x9')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('sudoku_9x9'::text);
    end if;
  end if;

  if p_game = 'logic_grid' and p_mode = '4' then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'logic_first_4cat')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('logic_first_4cat'::text);
    end if;
  end if;

  if p_game = 'reverse_recall' then
    if v_gp_best_length >= 6 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'reverse_length_6')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('reverse_length_6'::text);
      end if;
    end if;

    if v_gp_best_length >= 9 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'reverse_length_9')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('reverse_length_9'::text);
      end if;
    end if;
  end if;

  if p_game = 'speed_blitz' then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'blitz_weekly_participant')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('blitz_weekly_participant'::text);
    end if;

    if v_max_combo >= 10 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'blitz_combo_10')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('blitz_combo_10'::text);
      end if;
    end if;
  end if;

  if p_game = 'n_back' and p_mode = '3' and v_decisions >= 10 and v_accuracy >= 80 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'nback_3back_80')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('nback_3back_80'::text);
    end if;
  end if;

  if v_xp_week_start is distinct from v_current_week_start then
    v_xp_week_start := v_current_week_start;
    if v_result_week_start = v_current_week_start then
      v_xp_week := v_call_xp;
      if v_call_xp > 0 then
        v_weekly_xp_updated_at := now();
      end if;
    else
      v_xp_week := 0;
    end if;
  elsif v_result_week_start = v_current_week_start then
    v_xp_week := coalesce(v_xp_week, 0) + v_call_xp;
    if v_call_xp > 0 then
      v_weekly_xp_updated_at := now();
    end if;
  end if;

  update public.user_stats set
    total_xp = total_xp + v_call_xp,
    xp_day = case when v_update_xp_day then p_platform_day else xp_day end,
    xp_today = case when v_update_xp_day then v_day_xp_used else xp_today end,
    current_streak = v_current_streak,
    best_streak = greatest(best_streak, v_best_streak),
    streak_last_day = greatest(coalesce(streak_last_day, v_last_day), v_last_day),
    freezes_available = v_freezes_available,
    frozen_days = v_frozen_days,
    xp_week_start = v_xp_week_start,
    xp_week = v_xp_week,
    weekly_xp_updated_at = v_weekly_xp_updated_at,
    xp_updated_at = case when v_call_xp > 0 then now() else xp_updated_at end,
    updated_at = now()
  where user_id = p_user
  returning total_xp, best_streak
  into v_total_xp, v_persisted_best_streak;

  return jsonb_build_object(
    'result_id', v_result_id,
    'base_xp', v_base_xp,
    'xp_awarded', v_call_xp,
    'total_xp', v_total_xp,
    'streak', jsonb_build_object('current', v_current_streak, 'best', v_persisted_best_streak),
    'new_milestones', v_new_milestones,
    'challenge_credited', v_challenge_credited,
    'new_achievements', v_new_achievements,
    'freezes_available', v_freezes_available,
    'freeze_used', v_freeze_used
  );
end;
$function$;

revoke all on function public.record_game_result(text, text, date, text, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.record_game_result(text, text, date, text, jsonb, integer)
  to service_role;

-- ==========================================================================
-- 7. get_me_summary & get_logic_catalog optimizations
-- ==========================================================================
create or replace function public.get_me_summary(
  p_user text,
  p_today date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  return (
    select jsonb_build_object(
      'profile', (
        select to_jsonb(p)
        from (
          select display_name, timezone
          from public.profiles
          where id = p_user
        ) p
      ),
      'stats', (
        select to_jsonb(s)
        from (
          select
            total_xp,
            xp_today,
            xp_day,
            current_streak,
            best_streak,
            streak_last_day,
            freezes_available
          from public.user_stats
          where user_id = p_user
        ) s
      ),
      'progress', coalesce(
        (
          select jsonb_agg(to_jsonb(gp) order by gp.game)
          from (
            select game, best_level, best_score, best_length, solves, plays, unlocked
            from public.game_progress
            where user_id = p_user
          ) gp
        ),
        '[]'::jsonb
      ),
      'achievements', coalesce(
        (
          select jsonb_agg(to_jsonb(a) order by a.key)
          from (
            select key, title, description
            from public.achievements
          ) a
        ),
        '[]'::jsonb
      ),
      'unlocked', coalesce(
        (
          select jsonb_agg(to_jsonb(ua) order by ua.unlocked_at)
          from (
            select achievement_key, unlocked_at
            from public.user_achievements
            where user_id = p_user
          ) ua
        ),
        '[]'::jsonb
      ),
      'challenge_completed', exists (
        select 1
        from public.daily_challenge_completions
        where user_id = p_user
          and challenge_date = p_today
      )
    )
  );
end;
$$;

revoke all on function public.get_me_summary(text, date)
  from public, anon, authenticated;
grant execute on function public.get_me_summary(text, date)
  to service_role;

create or replace function public.get_logic_catalog(
  p_user_id text default null::text
)
returns table (
  id bigint,
  size smallint,
  title text,
  solved boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with solved as (
    select distinct (gr.payload ->> 'puzzle_id') as pid
    from public.game_results gr
    where p_user_id is not null
      and btrim(p_user_id) <> ''
      and gr.user_id = p_user_id
      and gr.game = 'logic_grid'
      and gr.payload ? 'puzzle_id'
  )
  select
    lp.id,
    lp.size,
    lp.payload ->> 'title' as title,
    (s.pid is not null) as solved
  from public.logic_puzzles lp
  left join solved s on s.pid = lp.id::text
  where lp.status = 'approved'
    and (lp.payload ->> 'title') is not null
    and length(btrim(lp.payload ->> 'title')) > 0
  order by lp.size asc, lp.id asc;
$$;

revoke all on function public.get_logic_catalog(text)
  from public, anon, authenticated;
grant execute on function public.get_logic_catalog(text)
  to service_role;

-- ==========================================================================
-- 8. cleanup_expired_retention_rows() & pg_cron hourly schedule
-- ==========================================================================
create or replace function public.cleanup_expired_retention_rows()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sessions integer := 0;
  v_verifications integer := 0;
  v_api_rate_limits integer := 0;
  v_nonces integer := 0;
  v_ba_rate_limits integer := 0;
  v_drafts integer := 0;
  v_expired_runs integer := 0;
  v_events integer := 0;
  v_cutoff_day date;
begin
  v_cutoff_day := (now() at time zone 'Asia/Riyadh')::date - 7;

  delete from public."session"
  where "expiresAt" < now() - interval '1 day';
  get diagnostics v_sessions = row_count;

  delete from public.verification
  where "expiresAt" < now() - interval '1 day';
  get diagnostics v_verifications = row_count;

  delete from public.api_rate_limits
  where expires_at < now() - interval '1 hour';
  get diagnostics v_api_rate_limits = row_count;

  delete from public.consumed_session_nonces
  where expires_at < now() - interval '1 hour';
  get diagnostics v_nonces = row_count;

  delete from public."rateLimit"
  where "lastRequest" < (extract(epoch from now() - interval '1 day') * 1000)::bigint;
  get diagnostics v_ba_rate_limits = row_count;

  delete from public.daily_drafts
  where platform_day < v_cutoff_day;
  get diagnostics v_drafts = row_count;

  update public.blitz_runs
  set
    status = 'expired',
    closed_at = started_at + interval '10 minutes'
  where status = 'open'
    and started_at < now() - interval '1 hour';
  get diagnostics v_expired_runs = row_count;

  with old_events as (
    select id
    from public.events
    where created_at < now() - interval '180 days'
    limit 10000
  )
  delete from public.events e
  using old_events oe
  where e.id = oe.id;
  get diagnostics v_events = row_count;

  return jsonb_build_object(
    'sessions_deleted', v_sessions,
    'verifications_deleted', v_verifications,
    'api_rate_limits_deleted', v_api_rate_limits,
    'nonces_deleted', v_nonces,
    'ba_rate_limits_deleted', v_ba_rate_limits,
    'daily_drafts_deleted', v_drafts,
    'blitz_runs_expired', v_expired_runs,
    'events_deleted', v_events
  );
end;
$$;

revoke all on function public.cleanup_expired_retention_rows()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_retention_rows()
  to service_role;

do $$
declare
  v_existing_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid
    into v_existing_job_id
    from cron.job
    where jobname = 'madarik_retention_cleanup'
    limit 1;

    if v_existing_job_id is not null then
      perform cron.unschedule(v_existing_job_id);
    end if;

    perform cron.schedule(
      'madarik_retention_cleanup',
      '17 * * * *',
      'select public.cleanup_expired_retention_rows();'
    );
  end if;
end $$;
