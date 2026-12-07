-- E1.6 (Part 2/3): Harden record_game_result concurrency locks, payload bounds,
-- first-solve XP guards, streak/challenge reporting, xp_updated_at, and atomic
-- daily draft cleanup.

begin;

create or replace function public.record_game_result(
  p_user text,
  p_game text,
  p_platform_day date,
  p_mode text,
  p_payload jsonb,
  p_score integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_facts jsonb;
  v_base_xp integer;
  v_awarded integer;
  v_call_xp integer := 0;
  v_score integer;
  v_result_id bigint;
  v_total_xp integer;
  v_xp_day date;
  v_xp_today integer;
  v_day_xp_used integer := 0;
  v_update_xp_day boolean := true;
  v_stored_best_streak integer := 0;
  v_persisted_best_streak integer := 0;
  v_current_streak integer;
  v_best_streak integer;
  v_earned_streak integer := 0;
  v_last_day date;
  v_new_milestones jsonb := '[]'::jsonb;
  v_milestone_days integer;
  v_milestone_xp integer;
  v_milestone_award integer;
  v_challenge_credited boolean := false;
  v_challenge_award integer;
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
  v_matrix_best integer;
  v_target_game text;
begin
  -- ------------------------------------------------------------------
  -- 1. Common input validation
  -- ------------------------------------------------------------------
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
  if p_game = 'speed_blitz' then
    -- close_blitz_run enforces the 10-minute close window and passes the run's
    -- started_at Riyadh date, which may be yesterday if the run crossed midnight.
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

  -- ------------------------------------------------------------------
  -- 2. Lock user_stats FIRST before any state/unlock/duplicate reads
  -- ------------------------------------------------------------------
  insert into public.user_stats (user_id) values (p_user)
  on conflict (user_id) do nothing;

  select total_xp, xp_day, xp_today, best_streak
  into v_total_xp, v_xp_day, v_xp_today, v_stored_best_streak
  from public.user_stats
  where user_id = p_user
  for update;

  if v_xp_day is null or v_xp_day < p_platform_day then
    v_day_xp_used := 0;
    v_update_xp_day := true;
  elsif v_xp_day = p_platform_day then
    v_day_xp_used := v_xp_today;
    v_update_xp_day := true;
  else
    -- Yesterday's midnight-crossing blitz run closed after today already had writes.
    v_update_xp_day := false;
    select coalesce(sum(gr.xp_awarded), 0)::int
    into v_day_xp_used
    from public.game_results gr
    where gr.user_id = p_user
      and gr.platform_day = p_platform_day;
  end if;

  -- ------------------------------------------------------------------
  -- 3. Per-game payload validation, bounds, duplicate guards & base XP
  -- ------------------------------------------------------------------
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

  else  -- speed_blitz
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
    v_base_xp := round(p_score / 10.0)::int
      + (case when v_max_combo >= 10 then 25 else 0 end);
    v_score := p_score;
  end if;

  -- ------------------------------------------------------------------
  -- 4. Award base XP within the 1,000/day cap
  -- ------------------------------------------------------------------
  v_awarded := greatest(0, least(v_base_xp, 1000 - v_day_xp_used));
  v_day_xp_used := v_day_xp_used + v_awarded;
  v_call_xp := v_call_xp + v_awarded;

  -- ------------------------------------------------------------------
  -- 5. Insert result row & atomically remove daily draft on daily_puzzle
  -- ------------------------------------------------------------------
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

  -- ------------------------------------------------------------------
  -- 6. game_progress: plays, solves, personal bests, adaptive unlocks
  -- ------------------------------------------------------------------
  if p_game = 'sudoku' then
    v_unlocked := jsonb_build_object(
      '6', (v_s4 + (case when p_mode = '4' then 1 else 0 end)) >= 3,
      '9', (v_s6 + (case when p_mode = '6' then 1 else 0 end)) >= 3
    );
  elsif p_game = 'n_back' then
    if p_mode = '2' and v_nlevel = 2 and v_decisions >= 10 and v_accuracy >= 80 then
      select count(*) into v_qualifying
      from public.game_results
      where user_id = p_user
        and game = 'n_back'
        and mode = '2'
        and (payload ->> 'decisions') ~ '^[0-9]+$'
        and (payload ->> 'decisions')::int >= 10
        and (payload ->> 'accuracy')::numeric >= 80;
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
    updated_at = now();

  -- ------------------------------------------------------------------
  -- 7. Streak recompute:
  --    - all results (gameplay + import) for streak continuity/display
  --    - gameplay-only results for streak milestone XP (+375 guard)
  -- ------------------------------------------------------------------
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
  into v_best_streak, v_current_streak, v_last_day;

  with gameplay_days as (
    select distinct platform_day as d
    from public.game_results
    where user_id = p_user
      and platform_day <= v_today
      and source = 'gameplay'
  ),
  numbered as (
    select d, d - (row_number() over (order by d))::int as grp
    from gameplay_days
  ),
  islands as (
    select min(d) as island_start, max(d) as island_end, count(*)::int as run_len
    from numbered
    group by grp
  )
  select coalesce((
    select run_len from islands
    where v_today between island_start and island_end
       or v_today - 1 between island_start and island_end
    limit 1
  ), 0)
  into v_earned_streak;

  -- ------------------------------------------------------------------
  -- 8. Daily challenge (bonus_xp records actual awarded XP)
  -- ------------------------------------------------------------------
  v_target_game := case extract(dow from p_platform_day)::int
    when 0 then 'sudoku'
    when 1 then 'n_back'
    when 2 then 'matrix'
    when 3 then 'reverse_recall'
    when 4 then 'logic_grid'
    when 5 then 'speed_blitz'
    else 'daily_puzzle'
  end;

  if p_game = v_target_game and (
    v_target_game in ('sudoku', 'logic_grid', 'daily_puzzle')
    or (v_target_game = 'n_back' and v_decisions >= 10 and v_accuracy >= 80)
    or (v_target_game = 'matrix' and v_score >= 3)
    or (v_target_game = 'reverse_recall' and v_score >= 5)
    or (v_target_game = 'speed_blitz' and v_score >= 30)
  ) then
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

  -- ------------------------------------------------------------------
  -- 9. Streak milestones (earned gameplay streak only)
  -- ------------------------------------------------------------------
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

  -- ------------------------------------------------------------------
  -- 10. Achievements
  -- ------------------------------------------------------------------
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

  if v_current_streak >= 30 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'streak_30')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('streak_30'::text);
    end if;
  end if;

  if p_game = 'matrix' then
    select best_level into v_matrix_best
    from public.game_progress
    where user_id = p_user and game = 'matrix';
    if coalesce(v_matrix_best, 0) >= 5 then
      insert into public.user_achievements (user_id, achievement_key)
      values (p_user, 'matrix_level_5')
      on conflict (user_id, achievement_key) do nothing;
      if found then
        v_new_achievements := v_new_achievements || to_jsonb('matrix_level_5'::text);
      end if;
    end if;
  end if;

  if p_game = 'daily_puzzle' and v_stages_passed = 6 and v_mistakes = 0 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'daily_perfect')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('daily_perfect'::text);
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

  if p_game = 'speed_blitz' and v_max_combo >= 10 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'blitz_combo_10')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('blitz_combo_10'::text);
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

  -- ------------------------------------------------------------------
  -- 11. Persist stats and return persisted best_streak
  -- ------------------------------------------------------------------
  update public.user_stats set
    total_xp = total_xp + v_call_xp,
    xp_day = case when v_update_xp_day then p_platform_day else xp_day end,
    xp_today = case when v_update_xp_day then v_day_xp_used else xp_today end,
    current_streak = v_current_streak,
    best_streak = greatest(best_streak, v_best_streak),
    streak_last_day = greatest(coalesce(streak_last_day, v_last_day), v_last_day),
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
    'new_achievements', v_new_achievements
  );
end;
$$;

revoke execute on function public.record_game_result(text, text, date, text, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.record_game_result(text, text, date, text, jsonb, integer)
  to service_role;

commit;
