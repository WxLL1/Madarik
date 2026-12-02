-- Performance RPCs and supporting indexes for /api/me, /api/games/word-connections/next,
-- and /api/games/sudoku/next, plus missing FK index on user_achievements.

create index if not exists user_achievements_achievement_key_idx
  on public.user_achievements (achievement_key);

create index if not exists game_results_sudoku_user_mode_idx
  on public.game_results (user_id, mode)
  where game = 'sudoku';

create or replace function public.get_me_summary(
  p_user text,
  p_today date
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile jsonb;
  v_stats jsonb;
  v_progress jsonb;
  v_achievements jsonb;
  v_unlocked jsonb;
  v_challenge_completed boolean;
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  select to_jsonb(p)
  into v_profile
  from (
    select display_name, timezone
    from public.profiles
    where id = p_user
  ) p;

  select to_jsonb(s)
  into v_stats
  from (
    select total_xp, xp_today, xp_day, current_streak, best_streak, streak_last_day
    from public.user_stats
    where user_id = p_user
  ) s;

  select coalesce(jsonb_agg(to_jsonb(gp) order by gp.game), '[]'::jsonb)
  into v_progress
  from (
    select game, best_level, best_score, best_length, solves, plays, unlocked
    from public.game_progress
    where user_id = p_user
  ) gp;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.key), '[]'::jsonb)
  into v_achievements
  from (
    select key, title, description
    from public.achievements
  ) a;

  select coalesce(jsonb_agg(to_jsonb(ua) order by ua.unlocked_at), '[]'::jsonb)
  into v_unlocked
  from (
    select achievement_key, unlocked_at
    from public.user_achievements
    where user_id = p_user
  ) ua;

  select exists (
    select 1
    from public.daily_challenge_completions
    where user_id = p_user
      and challenge_date = p_today
  )
  into v_challenge_completed;

  return jsonb_build_object(
    'profile', v_profile,
    'stats', v_stats,
    'progress', v_progress,
    'achievements', v_achievements,
    'unlocked', v_unlocked,
    'challenge_completed', coalesce(v_challenge_completed, false)
  );
end;
$$;

create or replace function public.get_word_connections_next(
  p_user_id text,
  p_today date,
  p_exclude_id uuid default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total_count integer;
  v_solved_count integer := 0;
  v_unsolved_count integer;
  v_repeat boolean;
  v_chosen_id uuid;
  v_chosen_payload jsonb;
begin
  if p_today is null then
    raise exception 'INVALID_PAYLOAD: p_today is required';
  end if;

  with eligible as (
    select p.id
    from public.puzzles p
    where p.type = 'word_connections'
      and p.status = 'approved'
      and (
        p.usage = 'bank'
        or (p.usage = 'daily' and p.publish_date < p_today)
      )
  ),
  solved as (
    select distinct (gr.payload ->> 'puzzle_id')::uuid as puzzle_id
    from public.game_results gr
    where p_user_id is not null
      and gr.user_id = p_user_id
      and gr.game = 'word_connections'
      and gr.score = 1
      and (gr.payload ? 'puzzle_id')
      and (gr.payload ->> 'puzzle_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ),
  classified as (
    select
      e.id,
      (s.puzzle_id is not null) as is_solved
    from eligible e
    left join solved s on s.puzzle_id = e.id
  ),
  counts as (
    select
      count(*)::int as total_cnt,
      count(*) filter (where is_solved)::int as solved_cnt,
      count(*) filter (where not is_solved)::int as unsolved_cnt
    from classified
  ),
  pick as (
    select c.id
    from classified c, counts cnt
    where (cnt.unsolved_cnt > 0 and not c.is_solved)
       or (cnt.unsolved_cnt = 0)
    order by
      case when p_exclude_id is not null and c.id = p_exclude_id then 1 else 0 end asc,
      random()
    limit 1
  )
  select
    cnt.total_cnt,
    cnt.solved_cnt,
    cnt.unsolved_cnt,
    pk.id
  into
    v_total_count,
    v_solved_count,
    v_unsolved_count,
    v_chosen_id
  from counts cnt
  left join pick pk on true;

  if v_total_count is null or v_total_count = 0 or v_chosen_id is null then
    return null;
  end if;

  select p.payload
  into v_chosen_payload
  from public.puzzles p
  where p.id = v_chosen_id;

  v_repeat := (p_user_id is not null and v_unsolved_count = 0);

  return jsonb_build_object(
    'puzzle', jsonb_build_object(
      'id', v_chosen_id,
      'payload', v_chosen_payload
    ),
    'repeat', v_repeat,
    'solved_count', v_solved_count,
    'total_count', v_total_count
  );
end;
$$;

create or replace function public.get_sudoku_solves(
  p_user_id text
) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    '4', coalesce(count(*) filter (where mode = '4'), 0),
    '6', coalesce(count(*) filter (where mode = '6'), 0),
    '9', coalesce(count(*) filter (where mode = '9'), 0)
  )
  from public.game_results
  where user_id = p_user_id
    and game = 'sudoku';
$$;

revoke execute on function public.get_me_summary(text, date)
  from public, anon, authenticated;
grant execute on function public.get_me_summary(text, date)
  to service_role;

revoke execute on function public.get_word_connections_next(text, date, uuid)
  from public, anon, authenticated;
grant execute on function public.get_word_connections_next(text, date, uuid)
  to service_role;

revoke execute on function public.get_sudoku_solves(text)
  from public, anon, authenticated;
grant execute on function public.get_sudoku_solves(text)
  to service_role;
