-- Validation fixture for all 5 PRD §3 KPI queries in supabase/queries/d7-retention.sql.
-- Read-only against production: creates session-scoped pg_temp tables (`"user"`,
-- `game_results`, `daily_challenge_completions`, `blitz_runs`, `events`) and cleans
-- them up at the end. Must be executed in ONE session/batch.
--
-- Fixture dates relative to "today" in Asia/Riyadh (`T`):
--   KPI 1 (D7 signed-up retention, target 20%):
--     u1, u2 signed up on T-9 (both observable): u1 played on T-2 (= cohort +7) -> returned; u2 did not -> 1/2 = 50.00% (>= 20% true)
--     u3 signed up on T-2 (not observable yet) -> excluded from exact denominator
--   KPI 2 (Signed-up daily finishers share, target 40%):
--     3 distinct daily finishers: 2 signedIn=true, 1 signedIn=false -> 2/3 = 66.67% (>= 40% true)
--   KPI 3 (Daily challenge started -> credited, target 60%):
--     Challenge target game on day T is determined dynamically by DOW:
--       we emit 3 signed-in `game_started` events for day T's exact challenge game,
--       and 2 `daily_challenge_completions` rows on day T -> 2/3 = 66.67% (>= 60% true)
--   KPI 4 (Weekly leaderboard participation, target 30%):
--     In current Riyadh week: u1 has closed blitz_run + gameplay result; u2 plays sudoku today (T);
--     u3 plays logic_grid today (T) -> 3 weekly active users (u1, u2, u3), 1 closed blitz participant (u1) = 1/3 = 33.33% (>= 30% true)
--   KPI 5 (Share rate across 8 games, target 10%):
--     5 `game_finished` across 8 games, 1 `share_clicked` (`daily_puzzle`) -> 1/5 = 20.00% (>= 10% true)
--
-- PASS condition: `actual_minus_expected = 0` and `expected_minus_actual = 0`.

create temp table "user" (like public."user" including defaults);
create temp table game_results (like public.game_results including defaults including identity);
create temp table daily_challenge_completions (like public.daily_challenge_completions including defaults);
create temp table blitz_runs (like public.blitz_runs including defaults);
create temp table events (like public.events including defaults including identity);

insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
select
  v.id,
  v.name,
  v.email,
  true,
  (((now() at time zone 'Asia/Riyadh')::date + v.day_offset)::timestamp + interval '10 hours')
    at time zone 'Asia/Riyadh',
  now()
from (values
  ('u1', 'لاعب 1', 'u1@example.test', -9),
  ('u2', 'لاعب 2', 'u2@example.test', -9),
  ('u3', 'لاعب 3', 'u3@example.test', -2)
) as v(id, name, email, day_offset);

insert into game_results (user_id, game, platform_day, mode, score, xp_awarded, source)
select
  v.user_id,
  v.game,
  (now() at time zone 'Asia/Riyadh')::date + v.day_offset,
  null,
  v.score,
  10,
  'gameplay'
from (values
  -- u1 played on T-2 (= T-9 + 7 -> D7 return) and today (T)
  ('u1', 'matrix', -2, 4),
  ('u1', 'speed_blitz', 0, 20),
  -- u2 active today (T = T-9 + 9, NOT D7), not in blitz
  ('u2', 'sudoku', 0, 100),
  -- u3 active today (T, signed up T-2), not in blitz
  ('u3', 'logic_grid', 0, 100)
) as v(user_id, game, day_offset, score);

insert into blitz_runs (id, user_id, week_start, question_ids, status, score, max_combo, correct, wrong, combo, closed_at)
values (
  '00000000-0000-0000-0000-000000000001'::uuid,
  'u1',
  (now() at time zone 'Asia/Riyadh')::date - extract(dow from (now() at time zone 'Asia/Riyadh')::date)::int,
  array[1, 2],
  'closed',
  20,
  3,
  10,
  1,
  0,
  now()
);

insert into daily_challenge_completions (user_id, challenge_date, bonus_xp)
values
  ('u1', (now() at time zone 'Asia/Riyadh')::date, 50),
  ('u2', (now() at time zone 'Asia/Riyadh')::date, 50);

with today_challenge as (
  select
    (now() at time zone 'Asia/Riyadh')::date as today,
    case extract(dow from (now() at time zone 'Asia/Riyadh')::date)::int
      when 0 then 'sudoku'
      when 1 then 'n_back'
      when 2 then 'matrix'
      when 3 then 'reverse_recall'
      when 4 then 'logic_grid'
      when 5 then 'speed_blitz'
      when 6 then 'daily_puzzle'
    end as challenge_game
)
insert into events (anon_id, event, props, puzzle_date, created_at)
select
  v.anon_id::uuid,
  v.event,
  replace(v.props_tpl, '__CHALLENGE_GAME__', tc.challenge_game)::jsonb,
  case when v.has_pd then tc.today else null end,
  (tc.today::timestamp + interval '11 hours') at time zone 'Asia/Riyadh'
from today_challenge tc
cross join (values
  -- 3 daily finishers: 2 signed in, 1 guest
  ('123e4567-e89b-42d3-a456-4266141740a1', 'game_finished', '{"game":"daily_puzzle","signedIn":true,"result":"won","mistakes":1,"stagesPassed":6}', true),
  ('123e4567-e89b-42d3-a456-4266141740a2', 'game_finished', '{"game":"daily_puzzle","signedIn":true,"result":"lost","mistakes":6,"stagesPassed":4}', true),
  ('123e4567-e89b-42d3-a456-4266141740a3', 'game_finished', '{"game":"daily_puzzle","signedIn":false,"result":"won","mistakes":0,"stagesPassed":6}', true),
  -- 2 additional game finishes across other games (total finishes = 5)
  ('123e4567-e89b-42d3-a456-4266141740a1', 'game_finished', '{"game":"sudoku","signedIn":true,"result":"won"}', false),
  ('123e4567-e89b-42d3-a456-4266141740a4', 'game_finished', '{"game":"speed_blitz","signedIn":false,"result":"completed","score":15}', false),
  -- 1 game share click + 1 profile rank share click (profile_rank excluded from 8-game share rate)
  ('123e4567-e89b-42d3-a456-4266141740a1', 'share_clicked', '{"game":"daily_puzzle"}', true),
  ('123e4567-e89b-42d3-a456-4266141740a1', 'share_clicked', '{"game":"profile_rank"}', false),
  -- 3 signed-in daily challenge starts + 1 guest daily challenge start (guest ignored)
  ('123e4567-e89b-42d3-a456-4266141740b1', 'game_started', '{"game":"__CHALLENGE_GAME__","signedIn":true}', false),
  ('123e4567-e89b-42d3-a456-4266141740b2', 'game_started', '{"game":"__CHALLENGE_GAME__","signedIn":true}', false),
  ('123e4567-e89b-42d3-a456-4266141740b3', 'game_started', '{"game":"__CHALLENGE_GAME__","signedIn":true}', false),
  ('123e4567-e89b-42d3-a456-4266141740b4', 'game_started', '{"game":"__CHALLENGE_GAME__","signedIn":false}', false)
) as v(anon_id, event, props_tpl, has_pd);

with now_riyadh as (
  select (now() at time zone 'Asia/Riyadh')::date as today
),
user_cohorts as (
  select
    u.id as user_id,
    (u."createdAt" at time zone 'Asia/Riyadh')::date as cohort_date
  from "user" u
),
user_activity_days as (
  select distinct gr.user_id, gr.platform_day as activity_day
  from game_results gr
  where gr.source = 'gameplay'
  union
  select distinct br.user_id, (br.started_at at time zone 'Asia/Riyadh')::date as activity_day
  from blitz_runs br
  where br.status = 'closed'
),
d7_assessed as (
  select
    uc.user_id,
    uc.cohort_date,
    (nr.today >= uc.cohort_date + 7) as observable_exact,
    exists (
      select 1
      from user_activity_days ua
      where ua.user_id = uc.user_id
        and ua.activity_day = uc.cohort_date + 7
    ) as returned_exact
  from user_cohorts uc
  cross join now_riyadh nr
),
kpi1_d7 as (
  select
    'signed_up_d7_retention'::text as kpi_key,
    count(*) filter (where observable_exact and returned_exact)::bigint as numerator,
    count(*) filter (where observable_exact)::bigint as denominator,
    20.00::numeric(5, 2) as target_pct
  from d7_assessed
),
daily_finishers as (
  select
    anon_id,
    coalesce(puzzle_date, (created_at at time zone 'Asia/Riyadh')::date) as day,
    bool_or(coalesce((props ->> 'signedIn')::boolean, false)) as is_signed_in
  from events
  where (event = 'game_finished' and props ->> 'game' = 'daily_puzzle')
     or event = 'daily_finished'
  group by anon_id, coalesce(puzzle_date, (created_at at time zone 'Asia/Riyadh')::date)
),
kpi2_daily_signup as (
  select
    'signed_up_daily_finishers_share'::text as kpi_key,
    count(*) filter (where is_signed_in)::bigint as numerator,
    count(*)::bigint as denominator,
    40.00::numeric(5, 2) as target_pct
  from daily_finishers
),
challenge_starts as (
  select distinct
    e.anon_id,
    (e.created_at at time zone 'Asia/Riyadh')::date as challenge_date
  from events e
  where e.event = 'game_started'
    and coalesce((e.props ->> 'signedIn')::boolean, false) = true
    and e.props ->> 'game' = (
      case extract(dow from (e.created_at at time zone 'Asia/Riyadh')::date)::int
        when 0 then 'sudoku'
        when 1 then 'n_back'
        when 2 then 'matrix'
        when 3 then 'reverse_recall'
        when 4 then 'logic_grid'
        when 5 then 'speed_blitz'
        when 6 then 'daily_puzzle'
      end
    )
),
challenge_credits as (
  select distinct dcc.user_id, dcc.challenge_date
  from daily_challenge_completions dcc
),
kpi3_daily_challenge as (
  select
    'daily_challenge_completion_rate'::text as kpi_key,
    (select count(*) from challenge_credits)::bigint as numerator,
    (select count(*) from challenge_starts)::bigint as denominator,
    60.00::numeric(5, 2) as target_pct
),
weekly_active_users as (
  select distinct
    gr.platform_day - extract(dow from gr.platform_day)::int as week_start,
    gr.user_id
  from game_results gr
  where gr.source = 'gameplay'
  union
  select distinct br.week_start, br.user_id
  from blitz_runs br
  where br.status = 'closed'
),
weekly_blitz_participants as (
  select distinct br.week_start, br.user_id
  from blitz_runs br
  where br.status = 'closed'
  union
  select distinct
    gr.platform_day - extract(dow from gr.platform_day)::int as week_start,
    gr.user_id
  from game_results gr
  where gr.source = 'gameplay'
    and gr.game = 'speed_blitz'
),
kpi4_weekly_blitz as (
  select
    'weekly_leaderboard_participation'::text as kpi_key,
    count(*) filter (where wbp.user_id is not null)::bigint as numerator,
    count(*)::bigint as denominator,
    30.00::numeric(5, 2) as target_pct
  from weekly_active_users wau
  left join weekly_blitz_participants wbp
    on wbp.week_start = wau.week_start
   and wbp.user_id = wau.user_id
),
game_finishes as (
  select
    case
      when event = 'daily_finished' then 'daily_puzzle'
      when event = 'matrix_played' then 'matrix'
      else props ->> 'game'
    end as game
  from events
  where event in ('game_finished', 'daily_finished', 'matrix_played')
),
game_shares as (
  select
    coalesce(
      props ->> 'game',
      case when puzzle_date is not null then 'daily_puzzle' end
    ) as game
  from events
  where event = 'share_clicked'
),
kpi5_share_rate as (
  select
    'share_rate'::text as kpi_key,
    (
      select count(*)
      from game_shares
      where game in (
        'daily_puzzle',
        'word_connections',
        'matrix',
        'sudoku',
        'logic_grid',
        'n_back',
        'reverse_recall',
        'speed_blitz'
      )
    )::bigint as numerator,
    (
      select count(*)
      from game_finishes
      where game in (
        'daily_puzzle',
        'word_connections',
        'matrix',
        'sudoku',
        'logic_grid',
        'n_back',
        'reverse_recall',
        'speed_blitz'
      )
    )::bigint as denominator,
    10.00::numeric(5, 2) as target_pct
),
actual as (
  select
    kpi_key,
    numerator,
    denominator,
    round(100.0 * numerator / nullif(denominator, 0), 2) as rate_pct,
    target_pct,
    (100.0 * numerator / nullif(denominator, 0)) >= target_pct as meets_target
  from (
    select * from kpi1_d7
    union all select * from kpi2_daily_signup
    union all select * from kpi3_daily_challenge
    union all select * from kpi4_weekly_blitz
    union all select * from kpi5_share_rate
  ) s
),
expected (kpi_key, numerator, denominator, rate_pct, target_pct, meets_target) as (
  values
    ('signed_up_d7_retention'::text,          1::bigint, 2::bigint, 50.00::numeric, 20.00::numeric, true),
    ('signed_up_daily_finishers_share'::text, 2::bigint, 3::bigint, 66.67::numeric, 40.00::numeric, true),
    ('daily_challenge_completion_rate'::text, 2::bigint, 3::bigint, 66.67::numeric, 60.00::numeric, true),
    ('weekly_leaderboard_participation'::text,1::bigint, 3::bigint, 33.33::numeric, 30.00::numeric, true),
    ('share_rate'::text,                      1::bigint, 5::bigint, 20.00::numeric, 10.00::numeric, true)
)
select
  (select count(*) from (select * from actual except select * from expected) d) as actual_minus_expected,
  (select count(*) from (select * from expected except select * from actual) d) as expected_minus_actual,
  (select json_agg(row_to_json(a) order by a.kpi_key) from actual a) as actual_rows;

drop table pg_temp.events;
drop table pg_temp.blitz_runs;
drop table pg_temp.daily_challenge_completions;
drop table pg_temp.game_results;
drop table pg_temp."user";
