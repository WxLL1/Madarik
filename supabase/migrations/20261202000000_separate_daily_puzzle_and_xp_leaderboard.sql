-- Separates Daily Puzzle (6-stage daily_puzzle) from Word Connections
-- (always-available word_connections) and restricts get_leaderboard to
-- speed_blitz (weekly) and xp (cumulative top-20 total_xp).

-- 1. Partition public.puzzles into scheduled 'daily' vs always-available 'bank'.
-- Keep 2026-11-23..2026-12-31 scheduled for daily (30+ day forward buffer)
-- and move 2027-01-01+ rows into the always-available bank with publish_date NULL
-- so /word-connections has 29 approved puzzles on day 1 without leaking future
-- scheduled daily puzzles.
alter table public.puzzles
  add column if not exists usage text not null default 'daily';

alter table public.puzzles
  drop constraint if exists puzzles_usage_check;

alter table public.puzzles
  add constraint puzzles_usage_check check (usage in ('daily', 'bank'));

create index if not exists puzzles_serving_usage_idx
  on public.puzzles (type, status, usage, publish_date);

update public.puzzles
set usage = 'bank',
    publish_date = null
where type = 'word_connections'
  and publish_date > date '2026-12-31';

-- 2. Partial unique index for the 6-stage daily_puzzle (1 attempt per Riyadh day)
-- plus supporting indexes for word_connections solved checks and XP leaderboard.
create unique index if not exists game_results_daily_puzzle_unique
  on public.game_results (user_id, platform_day)
  where game = 'daily_puzzle';

create index if not exists game_results_word_connections_user_puzzle_idx
  on public.game_results (user_id, ((payload ->> 'puzzle_id')))
  where game = 'word_connections' and (payload ? 'puzzle_id');

create index if not exists user_stats_xp_leaderboard_idx
  on public.user_stats (total_xp desc, updated_at asc)
  where total_xp > 0;

-- 3. Update record_game_result for daily_puzzle + word_connections.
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
  v_facts jsonb;
  v_base_xp integer;
  v_awarded integer;
  v_call_xp integer := 0;
  v_score integer;
  v_result_id bigint;
  v_total_xp integer;
  v_xp_day date;
  v_xp_today integer;
  v_current_streak integer;
  v_best_streak integer;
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
  v_challenge_nonce text;
  v_nonce_uuid uuid;
  v_logic_xp integer;
  v_correct integer;
  v_decisions integer;
  v_accuracy numeric;
  v_max_combo integer;
  v_s4 integer;
  v_s6 integer;
  v_nlevel integer;
  v_qualifying integer;
  v_solves_inc integer;
  v_unlocked jsonb;
  v_matrix_best integer;
  v_target_game text;
begin
  -- ------------------------------------------------------------------
  -- 1. Common validation
  -- ------------------------------------------------------------------
  if p_game is null or p_game not in (
    'daily_puzzle', 'word_connections', 'matrix', 'sudoku',
    'logic_grid', 'n_back', 'reverse_recall', 'speed_blitz'
  ) then
    raise exception 'INVALID_RESULT: unknown game "%"', p_game;
  end if;

  if p_platform_day is distinct from (now() at time zone 'Asia/Riyadh')::date then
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
  -- 2. Per-game payload validation and base XP
  -- ------------------------------------------------------------------
  if p_game = 'daily_puzzle' then
    if coalesce(v_facts ->> 'outcome', '') not in ('win', 'loss') then
      raise exception 'INVALID_PAYLOAD: daily outcome must be "win" or "loss"';
    end if;
    if jsonb_typeof(v_facts -> 'stages_passed') is distinct from 'number'
      or jsonb_typeof(v_facts -> 'total_mistakes') is distinct from 'number'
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
    v_base_xp := 20 + (25 * v_stages_passed)
      + (case when v_stages_passed = 6 then 30 else 0 end);
    v_score := v_stages_passed;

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
    if jsonb_typeof(v_facts -> 'mistakes') is distinct from 'number' then
      raise exception 'INVALID_PAYLOAD: word_connections mistakes must be a number';
    end if;
    v_mistakes := (v_facts ->> 'mistakes')::int;
    if v_mistakes < 0 or v_mistakes > 4 then
      raise exception 'INVALID_PAYLOAD: word_connections mistakes must be between 0 and 4';
    end if;
    if v_facts ->> 'outcome' = 'win' then
      v_base_xp := greatest(40, 100 - 10 * v_mistakes);
      v_score := 1;
    else
      v_base_xp := 20;
      v_score := 0;
    end if;

  elsif p_game = 'matrix' then
    if jsonb_typeof(v_facts -> 'best_level') is distinct from 'number' then
      raise exception 'INVALID_PAYLOAD: matrix best_level must be a number';
    end if;
    v_best_level := (v_facts ->> 'best_level')::int;
    if v_best_level < 1 then
      raise exception 'INVALID_PAYLOAD: matrix best_level must be at least 1';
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
      if jsonb_typeof(v_facts -> 'puzzle_id') is distinct from 'number' then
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

  elsif p_game = 'logic_grid' then
    if jsonb_typeof(v_facts -> 'puzzle_id') is distinct from 'number' then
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
    v_base_xp := v_logic_xp;
    v_score := 0;

  elsif p_game = 'n_back' then
    if jsonb_typeof(v_facts -> 'correct') is distinct from 'number'
      or jsonb_typeof(v_facts -> 'decisions') is distinct from 'number' then
      raise exception 'INVALID_PAYLOAD: n_back correct and decisions must be numbers';
    end if;
    v_correct := (v_facts ->> 'correct')::int;
    v_decisions := (v_facts ->> 'decisions')::int;
    if v_correct < 0 or v_decisions < 1 or v_correct > v_decisions then
      raise exception 'INVALID_PAYLOAD: n_back responses are inconsistent';
    end if;
    v_accuracy := round(v_correct::numeric * 100 / v_decisions, 2);
    v_base_xp := least(150, 5 * v_correct) + 25;
    v_score := round(v_accuracy)::int;
    v_facts := jsonb_set(v_facts, '{accuracy}', to_jsonb(v_accuracy));

    select coalesce((unlocked ->> 'level')::int, 2) into v_nlevel
    from public.game_progress
    where user_id = p_user and game = 'n_back';
    v_nlevel := coalesce(v_nlevel, 2);
    if p_mode::int > v_nlevel then
      raise exception 'ADAPTIVE_LOCKED: N-Back % is not unlocked yet', p_mode;
    end if;

  elsif p_game = 'reverse_recall' then
    if jsonb_typeof(v_facts -> 'levels_completed') is distinct from 'number'
      or jsonb_typeof(v_facts -> 'best_length') is distinct from 'number' then
      raise exception 'INVALID_PAYLOAD: reverse recall facts must be numbers';
    end if;
    v_levels_completed := (v_facts ->> 'levels_completed')::int;
    v_best_length := (v_facts ->> 'best_length')::int;
    if v_levels_completed < 0 or v_best_length < 3 or v_best_length > 9 then
      raise exception 'INVALID_PAYLOAD: reverse recall facts are inconsistent';
    end if;
    v_base_xp := 10 * v_levels_completed + 50;
    v_score := v_best_length;

  else  -- speed_blitz
    if p_score is null or p_score < 0 then
      raise exception 'INVALID_RESULT: blitz score must be a non-negative integer';
    end if;
    if jsonb_typeof(v_facts -> 'max_combo') is distinct from 'number'
      or jsonb_typeof(v_facts -> 'correct') is distinct from 'number'
      or jsonb_typeof(v_facts -> 'wrong') is distinct from 'number' then
      raise exception 'INVALID_PAYLOAD: blitz counters must be numbers';
    end if;
    v_max_combo := (v_facts ->> 'max_combo')::int;
    if v_max_combo < 0
      or (v_facts ->> 'correct')::int < 0
      or (v_facts ->> 'wrong')::int < 0 then
      raise exception 'INVALID_PAYLOAD: blitz counters cannot be negative';
    end if;
    v_base_xp := round(p_score / 10.0)::int
      + (case when v_max_combo >= 10 then 25 else 0 end);
    v_score := p_score;
  end if;

  -- ------------------------------------------------------------------
  -- 3. Daily-puzzle idempotency
  -- ------------------------------------------------------------------
  if p_game = 'daily_puzzle' and exists (
    select 1 from public.game_results
    where user_id = p_user
      and game = 'daily_puzzle'
      and platform_day = p_platform_day
  ) then
    raise exception 'DAILY_RESULT_EXISTS: the daily puzzle already has a result for %',
      p_platform_day;
  end if;

  -- ------------------------------------------------------------------
  -- 4. Lock user_stats and award XP within the 1,000/day cap
  -- ------------------------------------------------------------------
  insert into public.user_stats (user_id) values (p_user)
  on conflict (user_id) do nothing;

  select total_xp, xp_day, xp_today
  into v_total_xp, v_xp_day, v_xp_today
  from public.user_stats
  where user_id = p_user
  for update;

  if v_xp_day is distinct from p_platform_day then
    v_xp_today := 0;
  end if;

  v_awarded := greatest(0, least(v_base_xp, 1000 - v_xp_today));
  v_xp_today := v_xp_today + v_awarded;
  v_call_xp := v_call_xp + v_awarded;

  -- ------------------------------------------------------------------
  -- 5. Insert result row
  -- ------------------------------------------------------------------
  begin
    insert into public.game_results (user_id, game, platform_day, mode, score, payload, xp_awarded)
    values (p_user, p_game, p_platform_day, p_mode, v_score, v_facts, v_awarded)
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

  -- ------------------------------------------------------------------
  -- 6. game_progress: plays, solves, personal bests, adaptive unlocks
  -- ------------------------------------------------------------------
  v_solves_inc := case
    when p_game in ('sudoku', 'logic_grid') then 1
    when p_game = 'word_connections' and v_score = 1 then 1
    when p_game = 'daily_puzzle' and v_score = 6 then 1
    else 0
  end;

  if p_game = 'sudoku' then
    v_unlocked := jsonb_build_object(
      '6', (v_s4 + (case when p_mode = '4' then 1 else 0 end)) >= 3,
      '9', (v_s6 + (case when p_mode = '6' then 1 else 0 end)) >= 3
    );
  elsif p_game = 'n_back' then
    if p_mode = '2' and v_nlevel = 2 and v_accuracy >= 80 then
      select count(*) into v_qualifying
      from public.game_results
      where user_id = p_user
        and game = 'n_back'
        and mode = '2'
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
  -- 7. Streak recompute from result days
  -- ------------------------------------------------------------------
  with days as (
    select distinct platform_day as d
    from public.game_results
    where user_id = p_user and platform_day <= p_platform_day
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
      where p_platform_day between island_start and island_end
         or p_platform_day - 1 between island_start and island_end
      limit 1
    ), 0),
    (select max(d) from days)
  into v_best_streak, v_current_streak, v_last_day;

  -- ------------------------------------------------------------------
  -- 8. Daily challenge (Saturday -> daily_puzzle)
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
    or (v_target_game = 'n_back' and v_accuracy >= 80)
    or (v_target_game = 'matrix' and v_score >= 3)
    or (v_target_game = 'reverse_recall' and v_score >= 5)
    or (v_target_game = 'speed_blitz' and v_score >= 30)
  ) then
    insert into public.daily_challenge_completions (user_id, challenge_date)
    values (p_user, p_platform_day)
    on conflict (user_id, challenge_date) do nothing;

    if found then
      v_challenge_credited := true;
      v_challenge_award := greatest(0, least(50, 1000 - v_xp_today));
      v_xp_today := v_xp_today + v_challenge_award;
      v_call_xp := v_call_xp + v_challenge_award;
    end if;
  end if;

  -- ------------------------------------------------------------------
  -- 9. Streak milestones
  -- ------------------------------------------------------------------
  for v_milestone_days, v_milestone_xp in
    select days, xp from (values (3, 25), (7, 50), (14, 100), (30, 200)) as m(days, xp)
  loop
    if v_current_streak >= v_milestone_days then
      v_milestone_award := greatest(0, least(v_milestone_xp, 1000 - v_xp_today));
      insert into public.user_milestones (user_id, milestone, xp_awarded)
      values (p_user, v_milestone_days::text, v_milestone_award)
      on conflict (user_id, milestone) do nothing;

      if found then
        v_new_milestones := v_new_milestones || to_jsonb(v_milestone_days);
        v_xp_today := v_xp_today + v_milestone_award;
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

  if p_game = 'n_back' and p_mode = '3' and v_accuracy >= 80 then
    insert into public.user_achievements (user_id, achievement_key)
    values (p_user, 'nback_3back_80')
    on conflict (user_id, achievement_key) do nothing;
    if found then
      v_new_achievements := v_new_achievements || to_jsonb('nback_3back_80'::text);
    end if;
  end if;

  -- ------------------------------------------------------------------
  -- 11. Persist stats and return summary
  -- ------------------------------------------------------------------
  update public.user_stats set
    total_xp = total_xp + v_call_xp,
    xp_day = p_platform_day,
    xp_today = v_xp_today,
    current_streak = v_current_streak,
    best_streak = greatest(best_streak, v_best_streak),
    streak_last_day = v_last_day,
    updated_at = now()
  where user_id = p_user;

  select total_xp into v_total_xp from public.user_stats where user_id = p_user;

  return jsonb_build_object(
    'result_id', v_result_id,
    'base_xp', v_base_xp,
    'xp_awarded', v_call_xp,
    'total_xp', v_total_xp,
    'streak', jsonb_build_object('current', v_current_streak, 'best', v_best_streak),
    'new_milestones', v_new_milestones,
    'challenge_credited', v_challenge_credited,
    'new_achievements', v_new_achievements
  );
end;
$$;

-- 4. Restrict get_leaderboard to speed_blitz (weekly) and xp (cumulative total_xp).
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
          us.updated_at as "achievedAt"
        from public.user_stats us
        join public."user" u on u.id = us.user_id
        left join public.profiles pr on pr.id = us.user_id
        where us.total_xp > 0
        order by us.total_xp desc, us.updated_at asc
        limit 20
      ) x;

    else
      raise exception 'INVALID_RESULT: game "%" has no leaderboard', p_game;
  end case;

  return v_rows;
end;
$$;

revoke execute on function public.record_game_result(text, text, date, text, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.record_game_result(text, text, date, text, jsonb, integer)
  to service_role;

revoke execute on function public.get_leaderboard(text, text, date)
  from public, anon, authenticated;
grant execute on function public.get_leaderboard(text, text, date)
  to service_role;
