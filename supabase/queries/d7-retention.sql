-- D7 retention (PRD §7): the week-4 go/iterate/stop decision metric.
--
-- Definitions, exactly as the PRD pins them:
--   cohort    = first `first_visit` civil date per anon_id, always converted
--               to Asia/Riyadh civil dates (created_at is timestamptz; the
--               visitor's or server's local zone is never used).
--               puzzle_date is deliberately NOT used: first_visit has none,
--               and the cohort is a calendar fact, not a puzzle fact.
--   returned  = any event (any type) by the same anon_id on cohort day +7.
--               The ±1 window reports days +6..+8 as well.
--   Only cohorts whose window is fully in the past are counted in the rate
--   denominators (right-censoring): day +7 must be ≤ today for the exact
--   window, day +8 ≤ today for the ±1 window. Partial cohorts still appear
--   with their size, but their rate stays out of the math until complete.
--
-- Run in the Supabase SQL editor or psql. Read-only.
--
-- Output: one row per cohort date plus an overall total row (cohort_date
-- IS NULL, labelled below) with:
--   cohort_size      anon_ids whose first first_visit landed on the date
--   observable_exact how many have an observable exact +7 window
--   returned_exact   how many of those sent any event on day +7
--   d7_exact_pct     returned / observable * 100 (NULL when nothing observable)
--   observable_pm1   same, for the +6..+8 window
--   returned_pm1     any event on any day in +6..+8
--   d7_pm1_pct       returned / observable * 100
--
-- Decision rule (PRD §1): D7 ≥ 15% continue; 8–15% iterate; < 8% stop.
-- The exact window is the headline number; the ±1 window is the robustness
-- read for visitors whose "day 7" spans a timezone or late-night boundary.

with cohort as (
  select
    anon_id,
    min((created_at at time zone 'Asia/Riyadh')::date) as cohort_date
  from events
  where event = 'first_visit'
  group by anon_id
),
activity_days as (
  select distinct
    anon_id,
    (created_at at time zone 'Asia/Riyadh')::date as day
  from events
),
assessed as (
  select
    c.anon_id,
    c.cohort_date,
    ((now() at time zone 'Asia/Riyadh')::date >= c.cohort_date + 7) as observable_exact,
    ((now() at time zone 'Asia/Riyadh')::date >= c.cohort_date + 8) as observable_pm1,
    exists (
      select 1
      from activity_days a
      where a.anon_id = c.anon_id
        and a.day = c.cohort_date + 7
    ) as returned_exact,
    exists (
      select 1
      from activity_days a
      where a.anon_id = c.anon_id
        and a.day between c.cohort_date + 6 and c.cohort_date + 8
    ) as returned_pm1
  from cohort c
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
-- The row with cohort_date NULL is the overall rollup across all cohorts,
-- right-censored by the same rules.
