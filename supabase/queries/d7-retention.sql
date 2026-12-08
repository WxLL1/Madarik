-- Phase 2 Product KPIs (PRD §3): all 5 targets in one read-only SQL suite.
--
-- Targets (PRD §3):
--   1. D7 retention of signed-up players                       >= 20%
--   2. Signed-up share of daily finishers                       >= 40%
--   3. Daily challenge completion (started -> credited)         >= 60%
--   4. Weekly leaderboard participation (>= 1 blitz run/week)   >= 30%
--   5. Share rate (finished -> share click)                     >= 10%
--
-- All dates resolve strictly in Asia/Riyadh (UTC+3), matching game_results.platform_day
-- and blitz_runs.week_start (Sunday = 0). Uses index events (event, created_at).
-- Read-only: safe to execute in the Supabase SQL Editor or psql.

-- ============================================================================
-- Section 1: Executive PRD §3 KPI Scorecard (all 5 metrics side by side)
-- ============================================================================

with now_riyadh as (
  select (now() at time zone 'Asia/Riyadh')::date as today
),
-- KPI 1: D7 retention of signed-up players (right-censored cohort >= 7 days)
user_cohorts as (
  select
    u.id as user_id,
    (u."createdAt" at time zone 'Asia/Riyadh')::date as cohort_date
  from public."user" u
),
user_activity_days as (
  select distinct gr.user_id, gr.platform_day as activity_day
  from public.game_results gr
  where gr.source = 'gameplay'
  union
  select distinct br.user_id, (br.started_at at time zone 'Asia/Riyadh')::date as activity_day
  from public.blitz_runs br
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
    'D7 retention of signed-up players'::text as metric_label,
    count(*) filter (where observable_exact and returned_exact)::bigint as numerator,
    count(*) filter (where observable_exact)::bigint as denominator,
    20.00::numeric(5, 2) as target_pct
  from d7_assessed
),
-- KPI 2: Signed-up share of daily finishers
daily_finishers as (
  select
    anon_id,
    coalesce(puzzle_date, (created_at at time zone 'Asia/Riyadh')::date) as day,
    bool_or(coalesce((props ->> 'signedIn')::boolean, false)) as is_signed_in
  from public.events
  where (event = 'game_finished' and props ->> 'game' = 'daily_puzzle')
     or event = 'daily_finished'
  group by anon_id, coalesce(puzzle_date, (created_at at time zone 'Asia/Riyadh')::date)
),
kpi2_daily_signup as (
  select
    'signed_up_daily_finishers_share'::text as kpi_key,
    'Signed-up share of daily finishers'::text as metric_label,
    count(*) filter (where is_signed_in)::bigint as numerator,
    count(*)::bigint as denominator,
    40.00::numeric(5, 2) as target_pct
  from daily_finishers
),
-- KPI 3: Daily challenge completion (started -> credited)
challenge_starts as (
  select distinct
    e.anon_id,
    (e.created_at at time zone 'Asia/Riyadh')::date as challenge_date
  from public.events e
  where e.event = 'game_started'
    and coalesce((e.props ->> 'signedIn')::boolean, false) = true
    and (
      case extract(dow from (e.created_at at time zone 'Asia/Riyadh')::date)::int
        when 0 then (e.props ->> 'game') in ('sudoku', 'word_connections')
        when 1 then (e.props ->> 'game') in ('n_back', 'matrix')
        when 2 then (e.props ->> 'game') in ('matrix', 'word_connections')
        when 3 then (e.props ->> 'game') in ('reverse_recall', 'sudoku')
        when 4 then (e.props ->> 'game') in ('logic_grid', 'n_back')
        when 5 then (e.props ->> 'game') in ('speed_blitz', 'reverse_recall')
        when 6 then (e.props ->> 'game') in ('daily_puzzle', 'speed_blitz')
      end
    )
),
challenge_credits as (
  select distinct dcc.user_id, dcc.challenge_date
  from public.daily_challenge_completions dcc
),
kpi3_daily_challenge as (
  select
    'daily_challenge_completion_rate'::text as kpi_key,
    'Daily challenge completion (started -> credited)'::text as metric_label,
    (select count(*) from challenge_credits)::bigint as numerator,
    (select count(*) from challenge_starts)::bigint as denominator,
    60.00::numeric(5, 2) as target_pct
),
-- KPI 4: Weekly leaderboard participation (>= 1 blitz run/week per active user)
weekly_active_users as (
  select distinct
    gr.platform_day - extract(dow from gr.platform_day)::int as week_start,
    gr.user_id
  from public.game_results gr
  where gr.source = 'gameplay'
  union
  select distinct br.week_start, br.user_id
  from public.blitz_runs br
  where br.status = 'closed'
),
weekly_blitz_participants as (
  select distinct br.week_start, br.user_id
  from public.blitz_runs br
  where br.status = 'closed'
  union
  select distinct
    gr.platform_day - extract(dow from gr.platform_day)::int as week_start,
    gr.user_id
  from public.game_results gr
  where gr.source = 'gameplay'
    and gr.game = 'speed_blitz'
),
kpi4_weekly_blitz as (
  select
    'weekly_leaderboard_participation'::text as kpi_key,
    'Weekly leaderboard participation (>= 1 blitz run/week per active user)'::text as metric_label,
    count(*) filter (where wbp.user_id is not null)::bigint as numerator,
    count(*)::bigint as denominator,
    30.00::numeric(5, 2) as target_pct
  from weekly_active_users wau
  left join weekly_blitz_participants wbp
    on wbp.week_start = wau.week_start
   and wbp.user_id = wau.user_id
),
-- KPI 5: Share rate across the 8 games (finished -> share click)
game_finishes as (
  select
    case
      when event = 'daily_finished' then 'daily_puzzle'
      when event = 'matrix_played' then 'matrix'
      else props ->> 'game'
    end as game
  from public.events
  where event in ('game_finished', 'daily_finished', 'matrix_played')
),
game_shares as (
  select
    coalesce(
      props ->> 'game',
      case when puzzle_date is not null then 'daily_puzzle' end
    ) as game
  from public.events
  where event = 'share_clicked'
),
kpi5_share_rate as (
  select
    'share_rate'::text as kpi_key,
    'Share rate (finished -> share click)'::text as metric_label,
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
scorecard as (
  select * from kpi1_d7
  union all
  select * from kpi2_daily_signup
  union all
  select * from kpi3_daily_challenge
  union all
  select * from kpi4_weekly_blitz
  union all
  select * from kpi5_share_rate
)
select
  kpi_key,
  metric_label,
  numerator,
  denominator,
  round(100.0 * numerator / nullif(denominator, 0), 2) as rate_pct,
  target_pct,
  case
    when denominator = 0 then null
    else (100.0 * numerator / denominator) >= target_pct
  end as meets_target
from scorecard;

-- ============================================================================
-- Section 2: D7 Signed-up Cohort Breakdown (exact +7 and +-1 days)
-- ============================================================================

with user_cohorts as (
  select
    u.id as user_id,
    (u."createdAt" at time zone 'Asia/Riyadh')::date as cohort_date
  from public."user" u
),
user_activity_days as (
  select distinct gr.user_id, gr.platform_day as activity_day
  from public.game_results gr
  where gr.source = 'gameplay'
  union
  select distinct br.user_id, (br.started_at at time zone 'Asia/Riyadh')::date as activity_day
  from public.blitz_runs br
  where br.status = 'closed'
),
assessed as (
  select
    uc.user_id,
    uc.cohort_date,
    ((now() at time zone 'Asia/Riyadh')::date >= uc.cohort_date + 7) as observable_exact,
    ((now() at time zone 'Asia/Riyadh')::date >= uc.cohort_date + 8) as observable_pm1,
    exists (
      select 1
      from user_activity_days ua
      where ua.user_id = uc.user_id
        and ua.activity_day = uc.cohort_date + 7
    ) as returned_exact,
    exists (
      select 1
      from user_activity_days ua
      where ua.user_id = uc.user_id
        and ua.activity_day between uc.cohort_date + 6 and uc.cohort_date + 8
    ) as returned_pm1
  from user_cohorts uc
)
select
  cohort_date,
  count(*) as cohort_size,
  count(*) filter (where observable_exact) as observable_exact,
  count(*) filter (where observable_exact and returned_exact) as returned_exact,
  round(
    100.0
      * count(*) filter (where observable_exact and returned_exact)
      / nullif(count(*) filter (where observable_exact), 0),
    2
  ) as d7_exact_pct,
  count(*) filter (where observable_pm1) as observable_pm1,
  count(*) filter (where observable_pm1 and returned_pm1) as returned_pm1,
  round(
    100.0
      * count(*) filter (where observable_pm1 and returned_pm1)
      / nullif(count(*) filter (where observable_pm1), 0),
    2
  ) as d7_pm1_pct
from assessed
group by grouping sets ((cohort_date), ())
order by cohort_date nulls last;

-- ============================================================================
-- Section 3: Per-Game Share Rate Breakdown (all 8 games + rollup + profile_rank)
-- ============================================================================

with games(game, sort_order) as (
  values
    ('daily_puzzle', 1),
    ('word_connections', 2),
    ('matrix', 3),
    ('sudoku', 4),
    ('logic_grid', 5),
    ('n_back', 6),
    ('reverse_recall', 7),
    ('speed_blitz', 8),
    ('profile_rank', 9)
),
finishes as (
  select
    case
      when event = 'daily_finished' then 'daily_puzzle'
      when event = 'matrix_played' then 'matrix'
      else props ->> 'game'
    end as game,
    count(*)::bigint as finish_count
  from public.events
  where event in ('game_finished', 'daily_finished', 'matrix_played')
  group by 1
),
shares as (
  select
    coalesce(
      props ->> 'game',
      case when puzzle_date is not null then 'daily_puzzle' end
    ) as game,
    count(*)::bigint as share_count
  from public.events
  where event = 'share_clicked'
  group by 1
)
select
  g.game,
  coalesce(f.finish_count, 0)::bigint as finishes,
  coalesce(s.share_count, 0)::bigint as shares,
  round(
    100.0 * coalesce(s.share_count, 0) / nullif(f.finish_count, 0),
    2
  ) as share_rate_pct
from games g
left join finishes f on f.game = g.game
left join shares s on s.game = g.game
order by g.sort_order;
