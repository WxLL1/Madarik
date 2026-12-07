-- E1.6 (Part 3/3): Harden get_leaderboard, get_nback_state, start_blitz_run,
-- close_blitz_run, import_local_progress, and add atomic upsert_daily_draft RPC.

begin;

-- ============================================================
-- 1. get_leaderboard (break XP ties on xp_updated_at ASC)
-- ============================================================

create or replace function public.get_leaderboard(
  p_game text,
  p_category text,
  p_week_start date
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_rows jsonb;
begin
  if p_game not in ('speed_blitz', 'xp') then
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
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select best."userId", best."displayName", best.value, best."achievedAt"
        from (
          select distinct on (b.user_id)
            b.user_id as "userId",
            coalesce(pr.display_name, u.name) as "displayName",
            b.score as value,
            b.closed_at as "achievedAt"
          from public.blitz_runs b
          join public."user" u on u.id = b.user_id
          left join public.profiles pr on pr.id = b.user_id
          where b.week_start = p_week_start
            and b.status = 'closed'
          order by b.user_id, b.score desc, b.closed_at asc
        ) best
        order by best.value desc, best."achievedAt" asc
        limit 20
      ) x;

    when 'xp' then
      if p_category is not null then
        raise exception 'INVALID_RESULT: game "xp" takes no category';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select
          us.user_id as "userId",
          coalesce(pr.display_name, u.name) as "displayName",
          us.total_xp as value,
          us.xp_updated_at as "achievedAt"
        from public.user_stats us
        join public."user" u on u.id = us.user_id
        left join public.profiles pr on pr.id = us.user_id
        where us.total_xp > 0
        order by us.total_xp desc, us.xp_updated_at asc
        limit 20
      ) x;

    else
      raise exception 'INVALID_RESULT: game "%" has no leaderboard', p_game;
  end case;

  return v_rows;
end;
$$;

-- ============================================================
-- 2. get_nback_state (require decisions >= 10 for 3-Back promotion count)
-- ============================================================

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
    );

  return jsonb_build_object(
    'progress_row', v_progress,
    'qualifying_two_back_sessions', coalesce(v_qualifying, 0)
  );
end;
$$;

-- ============================================================
-- 3. start_blitz_run & close_blitz_run (advisory lock, active run guard, 10m window, started_at day)
-- ============================================================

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

  perform pg_advisory_xact_lock(hashtext('blitz_start:' || p_user_id));

  -- Expire any abandoned runs whose 10-minute close window already elapsed.
  update public.blitz_runs
  set
    status = 'expired',
    closed_at = started_at + interval '10 minutes'
  where user_id = p_user_id
    and status = 'open'
    and now() > started_at + interval '10 minutes';

  -- Reject concurrent starts while another run is still inside its 95s play window.
  if exists (
    select 1
    from public.blitz_runs br
    where br.user_id = p_user_id
      and br.status = 'open'
      and now() <= br.started_at + interval '95 seconds'
  ) then
    raise exception 'ACTIVE_RUN_EXISTS: an active speed blitz run is already in progress';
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

create or replace function public.close_blitz_run(
  p_user text,
  p_run_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.blitz_runs%rowtype;
  v_progression jsonb;
  v_run_day date;
begin
  select * into v_run from public.blitz_runs where id = p_run_id for update;
  if not found or v_run.user_id is distinct from p_user then
    raise exception 'RUN_NOT_FOUND: no blitz run % for this user', p_run_id;
  end if;
  if v_run.status <> 'open' then
    raise exception 'RUN_NOT_OPEN: blitz run % is already closed', p_run_id;
  end if;

  -- Enforce 10-minute max close window so open runs cannot be hoarded across days/weeks.
  if now() > v_run.started_at + interval '10 minutes' then
    raise exception 'WINDOW_CLOSED: blitz run % close window has expired', p_run_id;
  end if;

  v_run_day := (v_run.started_at at time zone 'Asia/Riyadh')::date;

  update public.blitz_runs
  set status = 'closed', closed_at = now()
  where id = p_run_id;

  select public.record_game_result(
    p_user,
    'speed_blitz',
    v_run_day,
    null,
    jsonb_build_object(
      'max_combo', v_run.max_combo,
      'correct', v_run.correct,
      'wrong', v_run.wrong
    ),
    v_run.score
  ) into v_progression;

  return jsonb_build_object(
    'run_id', v_run.id,
    'score', v_run.score,
    'max_combo', v_run.max_combo,
    'correct', v_run.correct,
    'wrong', v_run.wrong,
    'progression', v_progression
  );
end;
$$;

-- ============================================================
-- 4. import_local_progress (per-user lock, capped streak/plays, source = 'import')
-- ============================================================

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
  v_elapsed_ms jsonb;
  v_matrix jsonb;
  v_matrix_best integer;
  v_matrix_plays integer;
  v_imported integer := 0;
  v_matrix_imported boolean := false;
  v_requested_best_streak integer := 0;
  v_best_streak integer;
  v_best_run integer;
  v_current_streak integer;
  v_last_day date;
begin
  if p_user is null or length(p_user) = 0
    or p_payload is null
    or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'INVALID_PAYLOAD: import payload must be a JSON object';
  end if;

  perform pg_advisory_xact_lock(hashtext('import_progress:' || p_user));

  -- Serialize with record_game_result / upsert_daily_draft via user_stats row lock.
  insert into public.user_stats (user_id) values (p_user)
  on conflict (user_id) do nothing;

  perform 1
  from public.user_stats
  where user_id = p_user
  for update;

  v_today := (now() at time zone 'Asia/Riyadh')::date;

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

  if p_payload ? 'daily_records' and jsonb_typeof(p_payload -> 'daily_records') <> 'null' then
    if jsonb_typeof(p_payload -> 'daily_records') <> 'array' then
      raise exception 'INVALID_PAYLOAD: daily_records must be an array';
    end if;
    if jsonb_array_length(p_payload -> 'daily_records') > 90 then
      raise exception 'INVALID_PAYLOAD: daily_records cannot exceed 90 entries';
    end if;

    for v_record in
      select * from jsonb_array_elements(p_payload -> 'daily_records')
    loop
      if jsonb_typeof(v_record) <> 'object'
        or jsonb_typeof(v_record -> 'platform_day') <> 'string'
        or jsonb_typeof(v_record -> 'mistakes') <> 'number'
        or (v_record ->> 'mistakes') !~ '^[0-9]{1,2}$' then
        raise exception 'INVALID_PAYLOAD: malformed daily record entry';
      end if;

      begin
        v_day := (v_record ->> 'platform_day')::date;
      exception
        when invalid_datetime_format or datetime_field_overflow then
          raise exception 'INVALID_PAYLOAD: invalid daily record date';
      end;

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

      v_elapsed_ms := coalesce(v_record -> 'elapsed_ms', 'null'::jsonb);
      if jsonb_typeof(v_elapsed_ms) not in ('null', 'number') then
        raise exception 'INVALID_PAYLOAD: elapsed_ms must be null or a number';
      end if;

      begin
        insert into public.game_results
          (user_id, game, platform_day, mode, score, payload, xp_awarded, source)
        values (
          p_user,
          'daily_connections',
          v_day,
          null,
          0,
          jsonb_build_object(
            'outcome', v_outcome,
            'mistakes', v_mistakes,
            'elapsed_ms', v_elapsed_ms
          ),
          0,
          'import'
        );
      exception
        when unique_violation then
          raise exception 'INVALID_PAYLOAD: duplicate daily record for %', v_day;
      end;

      v_imported := v_imported + 1;
    end loop;
  end if;

  v_matrix := p_payload -> 'matrix';
  if v_matrix is not null and jsonb_typeof(v_matrix) = 'object' then
    if jsonb_typeof(v_matrix -> 'best_level') = 'number'
      and (v_matrix ->> 'best_level') ~ '^[0-9]{1,3}$'
      and jsonb_typeof(v_matrix -> 'plays') = 'number'
      and (v_matrix ->> 'plays') ~ '^[0-9]{1,9}$' then
      v_matrix_best := (v_matrix ->> 'best_level')::int;
      v_matrix_plays := (v_matrix ->> 'plays')::int;
      if v_matrix_best >= 1 and v_matrix_best <= 34 and v_matrix_plays >= 1 then
        v_matrix_plays := least(v_matrix_plays, 100000);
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
  end if;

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

  if p_payload ? 'best_streak' and jsonb_typeof(p_payload -> 'best_streak') <> 'null' then
    if jsonb_typeof(p_payload -> 'best_streak') <> 'number'
      or (p_payload ->> 'best_streak') !~ '^-?[0-9]{1,9}$' then
      raise exception 'INVALID_PAYLOAD: best_streak must be an integer';
    end if;
    v_requested_best_streak := (p_payload ->> 'best_streak')::int;
    if v_requested_best_streak < 0 then
      raise exception 'INVALID_PAYLOAD: best_streak cannot be negative';
    end if;
  end if;

  -- Cap best_streak strictly to imported daily_records count (<= 90).
  v_best_streak := greatest(
    least(v_requested_best_streak, v_imported),
    coalesce(v_best_run, 0)
  );

  update public.user_stats set
    current_streak = v_current_streak,
    best_streak = greatest(best_streak, v_best_streak),
    streak_last_day = v_last_day,
    updated_at = now()
  where user_id = p_user;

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

-- ============================================================
-- 5. upsert_daily_draft (atomic check + monotonic stage progression)
-- ============================================================

create or replace function public.upsert_daily_draft(
  p_user text,
  p_platform_day date,
  p_draft jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_next_stage integer;
  v_completed_len integer;
  v_existing_day date;
  v_existing_draft jsonb;
  v_existing_stage integer;
begin
  if p_user is null or length(p_user) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  v_today := (now() at time zone 'Asia/Riyadh')::date;
  if p_platform_day is distinct from v_today then
    raise exception 'INVALID_RESULT: platform_day must be the current Asia/Riyadh day';
  end if;

  if p_draft is null or jsonb_typeof(p_draft) <> 'object' then
    raise exception 'INVALID_PAYLOAD: draft must be a JSON object';
  end if;

  if jsonb_typeof(p_draft -> 'currentStageIndex') is distinct from 'number'
    or (p_draft ->> 'currentStageIndex') !~ '^[0-9]{1,2}$'
    or jsonb_typeof(p_draft -> 'completedStages') is distinct from 'array' then
    raise exception 'INVALID_PAYLOAD: draft shape is invalid';
  end if;

  v_next_stage := (p_draft ->> 'currentStageIndex')::int;
  v_completed_len := jsonb_array_length(p_draft -> 'completedStages');
  if v_next_stage < 0 or v_next_stage > 5 or v_next_stage <> v_completed_len then
    raise exception 'INVALID_PAYLOAD: draft stage index is invalid';
  end if;

  insert into public.user_stats (user_id) values (p_user)
  on conflict (user_id) do nothing;

  perform 1
  from public.user_stats
  where user_id = p_user
  for update;

  if exists (
    select 1
    from public.game_results gr
    where gr.user_id = p_user
      and gr.game = 'daily_puzzle'
      and gr.platform_day = p_platform_day
  ) then
    raise exception 'DAILY_RESULT_EXISTS: the daily puzzle already has a result for %',
      p_platform_day;
  end if;

  select dd.platform_day, dd.draft
  into v_existing_day, v_existing_draft
  from public.daily_drafts dd
  where dd.user_id = p_user
  for update;

  if found and v_existing_day = p_platform_day then
    v_existing_stage := coalesce((v_existing_draft ->> 'currentStageIndex')::int, 0);
    if v_next_stage < v_existing_stage then
      raise exception 'INVALID_PAYLOAD: draft stage index cannot regress';
    end if;
  end if;

  insert into public.daily_drafts (user_id, platform_day, draft, updated_at)
  values (p_user, p_platform_day, p_draft, now())
  on conflict (user_id) do update set
    platform_day = excluded.platform_day,
    draft = excluded.draft,
    updated_at = now();

  return jsonb_build_object('saved', true);
end;
$$;

-- ============================================================
-- 6. Least-privilege grants (PRD §7)
-- ============================================================

revoke execute on function public.get_leaderboard(text, text, date)
  from public, anon, authenticated;
grant execute on function public.get_leaderboard(text, text, date)
  to service_role;

revoke execute on function public.get_nback_state(text)
  from public, anon, authenticated;
grant execute on function public.get_nback_state(text)
  to service_role;

revoke execute on function public.start_blitz_run(text, date, timestamptz, timestamptz, integer, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.start_blitz_run(text, date, timestamptz, timestamptz, integer, integer, integer, integer)
  to service_role;

revoke execute on function public.close_blitz_run(text, uuid)
  from public, anon, authenticated;
grant execute on function public.close_blitz_run(text, uuid)
  to service_role;

revoke execute on function public.import_local_progress(text, jsonb)
  from public, anon, authenticated;
grant execute on function public.import_local_progress(text, jsonb)
  to service_role;

revoke execute on function public.upsert_daily_draft(text, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.upsert_daily_draft(text, date, jsonb)
  to service_role;

commit;
