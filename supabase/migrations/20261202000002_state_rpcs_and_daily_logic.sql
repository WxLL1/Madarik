-- Consolidates /api/games/daily/state and /api/games/speed-blitz/state into
-- single-round-trip RPCs and adds a lightweight candidate RPC for cold daily
-- logic_grid selection without transferring all full puzzle payloads.

create or replace function public.get_daily_state(
  p_user text,
  p_today date
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result_payload jsonb;
  v_draft_day date;
  v_draft jsonb;
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  select gr.payload
  into v_result_payload
  from public.game_results gr
  where gr.user_id = p_user
    and gr.game = 'daily_puzzle'
    and gr.platform_day = p_today
  limit 1;

  select dd.platform_day, dd.draft
  into v_draft_day, v_draft
  from public.daily_drafts dd
  where dd.user_id = p_user
  limit 1;

  return jsonb_build_object(
    'result_payload', v_result_payload,
    'draft_day', v_draft_day,
    'draft', v_draft
  );
end;
$$;

create or replace function public.get_blitz_state(
  p_user text,
  p_week_start date,
  p_day_start timestamptz,
  p_day_end timestamptz
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_runs_today integer := 0;
  v_weekly_best integer;
  v_plays integer := 0;
  v_best_score integer := 0;
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  select count(*)::int
  into v_runs_today
  from public.blitz_runs br
  where br.user_id = p_user
    and br.started_at >= p_day_start
    and br.started_at < p_day_end;

  select br.score
  into v_weekly_best
  from public.blitz_runs br
  where br.user_id = p_user
    and br.week_start = p_week_start
    and br.status = 'closed'
  order by br.score desc
  limit 1;

  select gp.plays, gp.best_score
  into v_plays, v_best_score
  from public.game_progress gp
  where gp.user_id = p_user
    and gp.game = 'speed_blitz'
  limit 1;

  return jsonb_build_object(
    'runs_today', coalesce(v_runs_today, 0),
    'weekly_best', v_weekly_best,
    'plays', coalesce(v_plays, 0),
    'best_score', coalesce(v_best_score, 0)
  );
end;
$$;

create or replace function public.get_daily_logic_candidates(
  p_size integer
) returns table (
  id bigint,
  size integer,
  direct_clues integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    lp.id,
    lp.size::int as size,
    coalesce((
      select count(*)::int
      from jsonb_array_elements(coalesce(lp.payload -> 'clues', '[]'::jsonb)) as c
      where c -> 'relation' ->> 'kind' = 'is'
    ), 0) as direct_clues
  from public.logic_puzzles lp
  where lp.status = 'approved'
    and lp.size = p_size
  order by lp.id asc;
$$;

revoke execute on function public.get_daily_state(text, date)
  from public, anon, authenticated;
grant execute on function public.get_daily_state(text, date)
  to service_role;

revoke execute on function public.get_blitz_state(text, date, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_blitz_state(text, date, timestamptz, timestamptz)
  to service_role;

revoke execute on function public.get_daily_logic_candidates(integer)
  from public, anon, authenticated;
grant execute on function public.get_daily_logic_candidates(integer)
  to service_role;
