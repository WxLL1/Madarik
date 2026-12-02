-- Performance RPCs and supporting index for GET /api/games/n-back/state and
-- POST /api/games/speed-blitz/start (single round-trip RPCs + partial index).

create index if not exists game_results_n_back_user_mode_idx
  on public.game_results (user_id)
  where game = 'n_back' and mode = '2';

create or replace function public.get_nback_state(
  p_user_id text
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_progress jsonb;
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

  select coalesce(count(*)::int, 0)
  into v_qualifying
  from public.game_results gr
  where gr.user_id = p_user_id
    and gr.game = 'n_back'
    and gr.mode = '2'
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
        and (gr.payload ->> 'decisions') ~ '^[1-9][0-9]*$'
        and (gr.payload ->> 'correct')::bigint <= (gr.payload ->> 'decisions')::bigint
        and round(
          ((gr.payload ->> 'correct')::numeric * 10000)
          / (gr.payload ->> 'decisions')::numeric
        ) / 100 >= 80
      )
    );

  return jsonb_build_object(
    'progress_row', v_progress,
    'qualifying_two_back_sessions', coalesce(v_qualifying, 0)
  );
end;
$$;

create or replace function public.start_blitz_run(
  p_user_id text,
  p_week_start date,
  p_day_start_utc timestamptz,
  p_day_end_utc timestamptz,
  p_max_runs integer default 12,
  p_t1 integer default 60,
  p_t2 integer default 40,
  p_t3 integer default 60
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_runs_today integer := 0;
  v_questions jsonb;
  v_question_ids bigint[];
  v_run_id uuid;
  v_has_t1 boolean := false;
  v_has_t2 boolean := false;
  v_has_t3 boolean := false;
begin
  if p_user_id is null or length(p_user_id) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user_id is required';
  end if;

  if p_max_runs is null or p_max_runs < 1 then
    raise exception 'INVALID_PAYLOAD: p_max_runs must be positive';
  end if;

  select count(*)::int
  into v_runs_today
  from public.blitz_runs br
  where br.user_id = p_user_id
    and br.started_at >= p_day_start_utc
    and br.started_at < p_day_end_utc;

  if coalesce(v_runs_today, 0) >= p_max_runs then
    raise exception 'DAILY_RUN_LIMIT: daily speed blitz run limit reached';
  end if;

  with drawn as (
    select
      q.id,
      q.tier,
      q.payload - 'a' - 'b' - 'op' - 'rule' - 'missingIndex' - 'termsCount' - 'categories' - 'cycle' - 'shownCount' as public_payload,
      row_number() over (order by q.tier asc, ordinality_idx asc) as seq
    from (
      select
        d.id,
        d.tier,
        d.payload,
        row_number() over () as ordinality_idx
      from public.draw_blitz_questions(p_t1, p_t2, p_t3) d
    ) q
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', drawn.id,
          'tier', drawn.tier,
          'payload', drawn.public_payload
        )
        order by drawn.seq
      ),
      '[]'::jsonb
    ),
    coalesce(array_agg(drawn.id order by drawn.seq), array[]::bigint[]),
    coalesce(bool_or(drawn.tier = 1), false),
    coalesce(bool_or(drawn.tier = 2), false),
    coalesce(bool_or(drawn.tier = 3), false)
  into v_questions, v_question_ids, v_has_t1, v_has_t2, v_has_t3
  from drawn;

  if (p_t1 > 0 and not v_has_t1)
    or (p_t2 > 0 and not v_has_t2)
    or (p_t3 > 0 and not v_has_t3)
    or coalesce(array_length(v_question_ids, 1), 0) = 0 then
    raise exception 'PUZZLE_UNAVAILABLE: blitz question bank unavailable';
  end if;

  insert into public.blitz_runs (user_id, week_start, question_ids)
  values (p_user_id, p_week_start, v_question_ids)
  returning id into v_run_id;

  return jsonb_build_object(
    'run_id', v_run_id,
    'questions', v_questions
  );
end;
$$;

revoke execute on function public.get_nback_state(text)
  from public, anon, authenticated;
grant execute on function public.get_nback_state(text)
  to service_role;

revoke execute on function public.start_blitz_run(text, date, timestamptz, timestamptz, integer, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.start_blitz_run(text, date, timestamptz, timestamptz, integer, integer, integer, integer)
  to service_role;
