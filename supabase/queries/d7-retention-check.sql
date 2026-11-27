-- Validation fixture for d7-retention.sql. Read-only against production:
-- it creates a session-scoped TEMPORARY table named `events`, which Postgres
-- resolves ahead of public.events, so every statement below reads the fixture
-- and the production table is never written. Run as ONE session/batch
-- (Supabase SQL editor or psql); the temp table dies with the session.
--
-- The middle CTE chain mirrors d7-retention.sql exactly; regenerate this file
-- whenever the artifact changes so the copy cannot silently diverge.
--
-- Fixture (dates relative to "today" in Asia/Riyadh, so the check never ages):
--   cohort T-9, fully observable for both windows:
--     b1 returns exactly on day +7           -> exact + pm1
--     b2 returns only on day +6              -> pm1 only (exact upper bound)
--     b3 returns only on day +8              -> pm1 only (exact lower bound)
--     b4 never returns                       -> neither
--     b5 returns only on day +5              -> neither (outside ±1 window)
--   cohort T-7, observable for exact only (day +8 is still future):
--     a1 returns exactly on day +7 (= today) -> exact + pm1 (pm1 not counted:
--     a2 never returns                          its window is not observable)
--   cohort T (today): c1 unobservable either way.
--
-- Expected: T-9 exact 1/5 = 20%, pm1 3/5 = 60%; T-7 exact 1/2 = 50%, pm1
-- unobservable; T unobservable; total exact 2/7 = 28.57%, pm1 3/5 = 60%.
-- PASS condition: both EXCEPT diff counts are 0.

create temp table events (like public.events including defaults including identity);

insert into events (anon_id, event, props, puzzle_date, created_at)
select u.anon_id::uuid, u.event, u.props::jsonb,
       case when u.has_pd then (now() at time zone 'Asia/Riyadh')::date + u.day_offset end,
       (((now() at time zone 'Asia/Riyadh')::date + u.day_offset)::timestamp + interval '10 hours')
         at time zone 'Asia/Riyadh'
from (values
  ('123e4567-e89b-42d3-a456-4266141740a1', 'first_visit', '{}', -7, false),
  ('123e4567-e89b-42d3-a456-4266141740a1', 'daily_started', '{}', 0, true),
  ('123e4567-e89b-42d3-a456-4266141740a2', 'first_visit', '{}', -7, false),
  ('123e4567-e89b-42d3-a456-4266141740b1', 'first_visit', '{}', -9, false),
  ('123e4567-e89b-42d3-a456-4266141740b1', 'matrix_played', '{"level":1}', -2, false),
  ('123e4567-e89b-42d3-a456-4266141740b2', 'first_visit', '{}', -9, false),
  ('123e4567-e89b-42d3-a456-4266141740b2', 'daily_started', '{}', -3, true),
  ('123e4567-e89b-42d3-a456-4266141740b3', 'first_visit', '{}', -9, false),
  ('123e4567-e89b-42d3-a456-4266141740b3', 'daily_started', '{}', -1, true),
  ('123e4567-e89b-42d3-a456-4266141740b4', 'first_visit', '{}', -9, false),
  ('123e4567-e89b-42d3-a456-4266141740b5', 'first_visit', '{}', -9, false),
  ('123e4567-e89b-42d3-a456-4266141740b5', 'daily_started', '{}', -4, true),
  ('123e4567-e89b-42d3-a456-4266141740c1', 'first_visit', '{}', 0, false)
) as u(anon_id, event, props, day_offset, has_pd);

with cohort as (
  select anon_id, min((created_at at time zone 'Asia/Riyadh')::date) as cohort_date
  from events where event = 'first_visit' group by anon_id
),
activity_days as (
  select distinct anon_id, (created_at at time zone 'Asia/Riyadh')::date as day
  from events
),
assessed as (
  select
    c.anon_id, c.cohort_date,
    ((now() at time zone 'Asia/Riyadh')::date >= c.cohort_date + 7) as observable_exact,
    ((now() at time zone 'Asia/Riyadh')::date >= c.cohort_date + 8) as observable_pm1,
    exists (select 1 from activity_days a
            where a.anon_id = c.anon_id and a.day = c.cohort_date + 7) as returned_exact,
    exists (select 1 from activity_days a
            where a.anon_id = c.anon_id and a.day between c.cohort_date + 6 and c.cohort_date + 8) as returned_pm1
  from cohort c
),
actual as (
  select
    cohort_date,
    count(*) as cohort_size,
    count(*) filter (where observable_exact) as observable_exact,
    count(*) filter (where observable_exact and returned_exact) as returned_exact,
    round(100.0 * count(*) filter (where observable_exact and returned_exact)
          / nullif(count(*) filter (where observable_exact), 0), 2) as d7_exact_pct,
    count(*) filter (where observable_pm1) as observable_pm1,
    count(*) filter (where observable_pm1 and returned_pm1) as returned_pm1,
    round(100.0 * count(*) filter (where observable_pm1 and returned_pm1)
          / nullif(count(*) filter (where observable_pm1), 0), 2) as d7_pm1_pct
  from assessed
  group by grouping sets ((cohort_date), ())
),
expected (cohort_date, cohort_size, observable_exact, returned_exact, d7_exact_pct, observable_pm1, returned_pm1, d7_pm1_pct) as (
  values
    ((now() at time zone 'Asia/Riyadh')::date - 9, 5::bigint, 5::bigint, 1::bigint, 20.00, 5::bigint, 3::bigint, 60.00),
    ((now() at time zone 'Asia/Riyadh')::date - 7, 2::bigint, 2::bigint, 1::bigint, 50.00, 0::bigint, 0::bigint, null::numeric),
    ((now() at time zone 'Asia/Riyadh')::date,     1::bigint, 0::bigint, 0::bigint, null::numeric, 0::bigint, 0::bigint, null::numeric),
    (null::date,                                   8::bigint, 7::bigint, 2::bigint, 28.57, 5::bigint, 3::bigint, 60.00)
)
select
  (select count(*) from (select * from actual except select * from expected) d) as actual_minus_expected,
  (select count(*) from (select * from expected except select * from actual) d) as expected_minus_actual,
  (select json_agg(row_to_json(a))) as actual_rows
from actual a;

drop table pg_temp.events;
