-- Milestone E9.3: Opt-In Smart Web Push Reminders
-- - Adds public.push_subscriptions with RLS deny-by-default & revoked API roles
-- - Adds server-only SECURITY DEFINER RPCs for preferences, subscription lifecycle,
--   hourly due-reminder selection, and delivery outcome tracking

begin;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null
    references public."user"(id) on delete cascade,
  endpoint text unique not null
    check (char_length(endpoint) between 12 and 2000),
  p256dh text not null
    check (char_length(p256dh) between 16 and 512),
  auth text not null
    check (char_length(auth) between 8 and 256),
  preferred_hour integer not null default 20
    check (preferred_hour between 0 and 23),
  timezone text not null default 'Asia/Riyadh'
    check (char_length(timezone) between 3 and 64),
  daily_reminder_enabled boolean not null default true,
  friday_blitz_enabled boolean not null default true,
  last_daily_sent_date text null
    check (last_daily_sent_date is null or last_daily_sent_date ~ '^\d{4}-\d{2}-\d{2}$'),
  last_friday_sent_date text null
    check (last_friday_sent_date is null or last_friday_sent_date ~ '^\d{4}-\d{2}-\d{2}$'),
  failure_count integer not null default 0
    check (failure_count >= 0),
  last_error_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id, updated_at desc);

create index if not exists push_subscriptions_active_idx
  on public.push_subscriptions (preferred_hour)
  where failure_count < 5 and (daily_reminder_enabled = true or friday_blitz_enabled = true);

alter table public.push_subscriptions enable row level security;
revoke all privileges on table public.push_subscriptions
  from public, anon, authenticated;

create or replace function public.get_push_preferences(
  p_user_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_count integer := 0;
  v_latest record;
  v_streak integer := 0;
begin
  if btrim(coalesce(p_user_id, '')) = '' then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;

  select count(*)::integer
  into v_count
  from public.push_subscriptions
  where user_id = p_user_id
    and failure_count < 5;

  select
    preferred_hour,
    timezone,
    daily_reminder_enabled,
    friday_blitz_enabled
  into v_latest
  from public.push_subscriptions
  where user_id = p_user_id
    and failure_count < 5
  order by updated_at desc, id desc
  limit 1;

  select coalesce(current_streak, 0)
  into v_streak
  from public.user_stats
  where user_id = p_user_id;

  return jsonb_build_object(
    'hasSubscription', v_count > 0,
    'subscriptionCount', v_count,
    'preferredHour', coalesce(v_latest.preferred_hour, 20),
    'timezone', coalesce(v_latest.timezone, 'Asia/Riyadh'),
    'dailyReminderEnabled', coalesce(v_latest.daily_reminder_enabled, true),
    'fridayBlitzEnabled', coalesce(v_latest.friday_blitz_enabled, true),
    'currentStreak', coalesce(v_streak, 0)
  );
end;
$fn$;

revoke all on function public.get_push_preferences(text)
  from public, anon, authenticated;
grant execute on function public.get_push_preferences(text)
  to service_role;

create or replace function public.upsert_push_subscription(
  p_user_id text,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_preferred_hour integer,
  p_timezone text,
  p_daily_enabled boolean,
  p_friday_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_exists boolean;
  v_hour integer := coalesce(p_preferred_hour, 20);
  v_tz text := coalesce(nullif(btrim(p_timezone), ''), 'Asia/Riyadh');
begin
  if btrim(coalesce(p_user_id, '')) = '' then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;
  if btrim(coalesce(p_endpoint, '')) = '' then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;
  if v_hour < 0 or v_hour > 23 then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;

  select exists (
    select 1 from public."user" where id = p_user_id
  ) into v_user_exists;

  if not v_user_exists then
    raise exception 'MADARIK_UNAUTHORIZED';
  end if;

  insert into public.push_subscriptions (
    user_id,
    endpoint,
    p256dh,
    auth,
    preferred_hour,
    timezone,
    daily_reminder_enabled,
    friday_blitz_enabled,
    failure_count,
    last_error_at,
    updated_at
  )
  values (
    p_user_id,
    p_endpoint,
    p_p256dh,
    p_auth,
    v_hour,
    v_tz,
    coalesce(p_daily_enabled, true),
    coalesce(p_friday_enabled, true),
    0,
    null,
    now()
  )
  on conflict (endpoint) do update set
    user_id = excluded.user_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    preferred_hour = excluded.preferred_hour,
    timezone = excluded.timezone,
    daily_reminder_enabled = excluded.daily_reminder_enabled,
    friday_blitz_enabled = excluded.friday_blitz_enabled,
    failure_count = 0,
    last_error_at = null,
    updated_at = now();

  with ranked as (
    select
      id,
      row_number() over (order by updated_at desc, id desc) as rn
    from public.push_subscriptions
    where user_id = p_user_id
  )
  delete from public.push_subscriptions ps
  using ranked r
  where ps.id = r.id
    and r.rn > 5;

  return public.get_push_preferences(p_user_id);
end;
$fn$;

revoke all on function public.upsert_push_subscription(text, text, text, text, integer, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.upsert_push_subscription(text, text, text, text, integer, text, boolean, boolean)
  to service_role;

create or replace function public.update_push_preferences(
  p_user_id text,
  p_preferred_hour integer,
  p_timezone text,
  p_daily_enabled boolean,
  p_friday_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_hour integer := coalesce(p_preferred_hour, 20);
  v_tz text := coalesce(nullif(btrim(p_timezone), ''), 'Asia/Riyadh');
begin
  if btrim(coalesce(p_user_id, '')) = '' then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;

  if v_hour < 0 or v_hour > 23 then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;

  update public.push_subscriptions
  set
    preferred_hour = v_hour,
    timezone = v_tz,
    daily_reminder_enabled = coalesce(p_daily_enabled, daily_reminder_enabled),
    friday_blitz_enabled = coalesce(p_friday_enabled, friday_blitz_enabled),
    updated_at = now()
  where user_id = p_user_id;

  return public.get_push_preferences(p_user_id);
end;
$fn$;

revoke all on function public.update_push_preferences(text, integer, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.update_push_preferences(text, integer, text, boolean, boolean)
  to service_role;

create or replace function public.delete_push_subscription(
  p_user_id text,
  p_endpoint text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_removed integer := 0;
  v_remaining integer := 0;
begin
  if btrim(coalesce(p_user_id, '')) = '' then
    raise exception 'MADARIK_INVALID_PAYLOAD';
  end if;

  if p_endpoint is null then
    delete from public.push_subscriptions
    where user_id = p_user_id;
  else
    delete from public.push_subscriptions
    where user_id = p_user_id
      and endpoint = p_endpoint;
  end if;

  get diagnostics v_removed = row_count;

  select count(*)::integer
  into v_remaining
  from public.push_subscriptions
  where user_id = p_user_id
    and failure_count < 5;

  return jsonb_build_object(
    'removedCount', v_removed,
    'remainingCount', v_remaining
  );
end;
$fn$;

revoke all on function public.delete_push_subscription(text, text)
  from public, anon, authenticated;
grant execute on function public.delete_push_subscription(text, text)
  to service_role;

create or replace function public.get_due_push_reminders(
  p_riyadh_date text,
  p_riyadh_hour integer,
  p_is_friday boolean,
  p_limit integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 200), 1), 500);
  v_today date := p_riyadh_date::date;
  v_rows jsonb := '[]'::jsonb;
begin
  with candidates as (
    select
      s.id,
      s.user_id,
      s.endpoint,
      s.p256dh,
      s.auth,
      s.preferred_hour,
      s.daily_reminder_enabled,
      s.friday_blitz_enabled,
      s.last_daily_sent_date,
      s.last_friday_sent_date,
      extract(
        hour from (
          now() at time zone (
            case
              when exists (
                select 1
                from pg_catalog.pg_timezone_names tz
                where tz.name = s.timezone
              ) then s.timezone
              else 'Asia/Riyadh'
            end
          )
        )
      )::integer as local_hour,
      exists (
        select 1
        from public.game_results gr
        where gr.user_id = s.user_id
          and gr.platform_day = v_today
      ) as played_today,
      coalesce(us.current_streak, 0) as current_streak
    from public.push_subscriptions s
    left join public.user_stats us on us.user_id = s.user_id
    where s.failure_count < 5
      and (s.daily_reminder_enabled = true or s.friday_blitz_enabled = true)
  ),
  due as (
    select
      c.id,
      c.endpoint,
      c.p256dh,
      c.auth,
      c.current_streak,
      (p_is_friday and c.friday_blitz_enabled and p_riyadh_hour >= 16 and c.last_friday_sent_date is distinct from p_riyadh_date) as due_friday,
      (c.daily_reminder_enabled and c.local_hour = c.preferred_hour and c.last_daily_sent_date is distinct from p_riyadh_date and not c.played_today) as due_daily
    from candidates c
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'endpoint', d.endpoint,
        'p256dh', d.p256dh,
        'auth', d.auth,
        'kind', case when d.due_friday then 'friday_blitz' else 'daily_reminder' end,
        'currentStreak', d.current_streak
      )
      order by d.id
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select *
    from due
    where due_friday or due_daily
    order by id
    limit v_limit
  ) d;

  return v_rows;
end;
$fn$;

revoke all on function public.get_due_push_reminders(text, integer, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.get_due_push_reminders(text, integer, boolean, integer)
  to service_role;

create or replace function public.record_push_delivery_outcomes(
  p_outcomes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_updated integer := 0;
  v_deleted integer := 0;
  v_step integer := 0;
begin
  with gone_rows as (
    select (item ->> 'id')::uuid as sub_id
    from jsonb_array_elements(coalesce(p_outcomes, '[]'::jsonb)) as item
    where item ->> 'status' = 'gone'
  )
  delete from public.push_subscriptions ps
  using gone_rows g
  where ps.id = g.sub_id;
  get diagnostics v_deleted = row_count;

  with sent_rows as (
    select
      (item ->> 'id')::uuid as sub_id,
      item ->> 'kind' as kind,
      coalesce(item ->> 'platformDay', item ->> 'riyadhDate') as platform_day
    from jsonb_array_elements(coalesce(p_outcomes, '[]'::jsonb)) as item
    where item ->> 'status' = 'sent'
  )
  update public.push_subscriptions ps
  set
    last_daily_sent_date = case when s.kind = 'daily_reminder' then s.platform_day else ps.last_daily_sent_date end,
    last_friday_sent_date = case when s.kind = 'friday_blitz' then s.platform_day else ps.last_friday_sent_date end,
    failure_count = 0,
    last_error_at = null,
    updated_at = now()
  from sent_rows s
  where ps.id = s.sub_id;
  get diagnostics v_updated = row_count;

  with failed_rows as (
    select (item ->> 'id')::uuid as sub_id
    from jsonb_array_elements(coalesce(p_outcomes, '[]'::jsonb)) as item
    where item ->> 'status' = 'failed'
  )
  update public.push_subscriptions ps
  set
    failure_count = ps.failure_count + 1,
    last_error_at = now(),
    updated_at = now()
  from failed_rows f
  where ps.id = f.sub_id;
  get diagnostics v_step = row_count;
  v_updated := v_updated + v_step;

  return jsonb_build_object(
    'updated', v_updated,
    'deleted', v_deleted
  );
end;
$fn$;

revoke all on function public.record_push_delivery_outcomes(jsonb)
  from public, anon, authenticated;
grant execute on function public.record_push_delivery_outcomes(jsonb)
  to service_role;

commit;
