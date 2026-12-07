-- E1.7: Daily Logic Grid pinning (`daily_bundles`), distributed fixed-window
-- rate limiting fallback (`api_rate_limits`), and server-issued game session
-- nonce replay protection (`consumed_session_nonces`).

begin;

-- ============================================================
-- 1. Daily Logic Grid pinning (prevents mid-day approval drift)
-- ============================================================

create table if not exists public.daily_bundles (
  platform_day date primary key,
  logic_puzzle_id bigint not null references public.logic_puzzles (id) on delete restrict,
  created_at timestamptz not null default now()
);

alter table public.daily_bundles enable row level security;

revoke all privileges on table public.daily_bundles
  from public, anon, authenticated;

create or replace function public.get_or_pin_daily_logic(
  p_platform_day date,
  p_size integer,
  p_difficulty text,
  p_rand double precision
) returns table (
  id bigint,
  size integer,
  payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_picked_id bigint;
  v_pool_ids bigint[];
  v_pool_len integer;
  v_idx integer;
  v_clamped_rand double precision;
begin
  if p_platform_day is null or p_size not in (3, 4) then
    return;
  end if;

  return query
  select
    lp.id,
    lp.size::int as size,
    lp.payload
  from public.daily_bundles db
  join public.logic_puzzles lp on lp.id = db.logic_puzzle_id
  where db.platform_day = p_platform_day
    and lp.status = 'approved';

  if found then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('daily_logic:' || p_platform_day::text));

  return query
  select
    lp.id,
    lp.size::int as size,
    lp.payload
  from public.daily_bundles db
  join public.logic_puzzles lp on lp.id = db.logic_puzzle_id
  where db.platform_day = p_platform_day
    and lp.status = 'approved';

  if found then
    return;
  end if;

  with candidates as (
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
  ),
  ordered as (
    select
      c.id,
      row_number() over (order by c.direct_clues desc, c.id asc) as rn_direct,
      row_number() over (order by c.id asc) as rn_id,
      count(*) over () as total_count
    from candidates c
  ),
  bucket as (
    select
      o.id,
      case
        when p_size = 3 and o.total_count >= 2 then o.rn_direct
        else o.rn_id
      end as sort_key
    from ordered o
    where
      not (p_size = 3 and o.total_count >= 2)
      or (
        p_difficulty = 'easy'
        and o.rn_direct <= ceil(o.total_count::numeric / 2.0)::int
      )
      or (
        p_difficulty <> 'easy'
        and o.rn_direct > floor(o.total_count::numeric / 2.0)::int
      )
  )
  select array_agg(b.id order by b.sort_key asc)
  into v_pool_ids
  from bucket b;

  v_pool_len := coalesce(array_length(v_pool_ids, 1), 0);
  if v_pool_len = 0 then
    return;
  end if;

  v_clamped_rand := greatest(
    0.0::double precision,
    least(0.999999999::double precision, coalesce(p_rand, 0.0))
  );
  v_idx := 1 + least(v_pool_len - 1, floor(v_clamped_rand * v_pool_len)::int);
  v_picked_id := v_pool_ids[v_idx];

  insert into public.daily_bundles (platform_day, logic_puzzle_id)
  values (p_platform_day, v_picked_id)
  on conflict (platform_day) do update
    set logic_puzzle_id = excluded.logic_puzzle_id
  where not exists (
    select 1
    from public.logic_puzzles existing_lp
    where existing_lp.id = public.daily_bundles.logic_puzzle_id
      and existing_lp.status = 'approved'
  );

  return query
  select
    lp.id,
    lp.size::int as size,
    lp.payload
  from public.daily_bundles db
  join public.logic_puzzles lp on lp.id = db.logic_puzzle_id
  where db.platform_day = p_platform_day
    and lp.status = 'approved';
end;
$$;

revoke execute on function public.get_or_pin_daily_logic(date, integer, text, double precision)
  from public, anon, authenticated;
grant execute on function public.get_or_pin_daily_logic(date, integer, text, double precision)
  to service_role;

-- ============================================================
-- 2. Distributed rate-limiting fallback (Postgres fixed window)
-- ============================================================

create table if not exists public.api_rate_limits (
  rate_key text primary key,
  window_start_ms bigint not null,
  request_count integer not null default 0 check (request_count >= 0),
  expires_at timestamptz not null
);

create index if not exists api_rate_limits_expires_at_idx
  on public.api_rate_limits (expires_at);

alter table public.api_rate_limits enable row level security;

revoke all privileges on table public.api_rate_limits
  from public, anon, authenticated;

create or replace function public.check_rate_limit(
  p_key text,
  p_max_requests integer,
  p_window_ms bigint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_now_ts timestamptz := clock_timestamp();
  v_expires_at timestamptz;
  v_window_start_ms bigint;
  v_count integer;
  v_allowed boolean;
  v_remaining integer;
  v_reset_at_ms bigint;
  v_retry_after_s integer := 0;
begin
  if p_key is null or btrim(p_key) = '' or p_max_requests < 1 or p_window_ms < 1 then
    raise exception 'INVALID_PAYLOAD: invalid rate limit parameters';
  end if;

  v_expires_at := v_now_ts + make_interval(secs => (p_window_ms::double precision / 1000.0));

  insert into public.api_rate_limits as rl (
    rate_key,
    window_start_ms,
    request_count,
    expires_at
  )
  values (
    p_key,
    v_now_ms,
    1,
    v_expires_at
  )
  on conflict (rate_key) do update set
    request_count = case
      when rl.window_start_ms + p_window_ms <= v_now_ms then 1
      else least(rl.request_count + 1, p_max_requests + 1)
    end,
    window_start_ms = case
      when rl.window_start_ms + p_window_ms <= v_now_ms then v_now_ms
      else rl.window_start_ms
    end,
    expires_at = case
      when rl.window_start_ms + p_window_ms <= v_now_ms then v_expires_at
      else rl.expires_at
    end
  returning rl.window_start_ms, rl.request_count
  into v_window_start_ms, v_count;

  v_reset_at_ms := v_window_start_ms + p_window_ms;
  v_allowed := v_count <= p_max_requests;
  v_remaining := greatest(0, p_max_requests - v_count);
  if not v_allowed then
    v_retry_after_s := greatest(
      1,
      ceil((v_reset_at_ms - v_now_ms)::numeric / 1000.0)::int
    );
  end if;

  if random() < 0.02 then
    delete from public.api_rate_limits
    where rate_key in (
      select stale.rate_key
      from public.api_rate_limits stale
      where stale.expires_at < v_now_ts
      limit 50
    );
  end if;

  return jsonb_build_object(
    'allowed', v_allowed,
    'remaining', v_remaining,
    'reset_at_ms', v_reset_at_ms,
    'retry_after_seconds', v_retry_after_s
  );
end;
$$;

revoke execute on function public.check_rate_limit(text, integer, bigint)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, bigint)
  to service_role;

-- ============================================================
-- 3. Consumed game session nonces (replay protection)
-- ============================================================

create table if not exists public.consumed_session_nonces (
  nonce text primary key,
  user_id text not null references public."user" (id) on delete cascade,
  game text not null,
  consumed_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists consumed_session_nonces_expires_at_idx
  on public.consumed_session_nonces (expires_at);

alter table public.consumed_session_nonces enable row level security;

revoke all privileges on table public.consumed_session_nonces
  from public, anon, authenticated;

create or replace function public.claim_session_nonce(
  p_nonce text,
  p_user_id text,
  p_game text,
  p_expires_at timestamptz
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed boolean := false;
begin
  if random() < 0.02 then
    delete from public.consumed_session_nonces
    where nonce in (
      select expired.nonce
      from public.consumed_session_nonces expired
      where expired.expires_at < now()
      limit 50
    );
  end if;

  insert into public.consumed_session_nonces (nonce, user_id, game, expires_at)
  values (p_nonce, p_user_id, p_game, p_expires_at)
  on conflict (nonce) do nothing;

  v_claimed := found;
  return v_claimed;
end;
$$;

create or replace function public.release_session_nonce(
  p_nonce text,
  p_user_id text
) returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.consumed_session_nonces
  where nonce = p_nonce
    and user_id = p_user_id;
$$;

revoke execute on function public.claim_session_nonce(text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.claim_session_nonce(text, text, text, timestamptz)
  to service_role;

revoke execute on function public.release_session_nonce(text, text)
  from public, anon, authenticated;
grant execute on function public.release_session_nonce(text, text)
  to service_role;

commit;
