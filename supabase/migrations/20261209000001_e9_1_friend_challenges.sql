-- Milestone E9.1: Async Friend Duels (/c/[code])
-- - Adds public.friend_challenges with RLS enabled (deny-by-default) and revoked API roles
-- - Adds server-only RPCs: create_friend_challenge, get_friend_challenge,
--   get_blitz_questions_by_ids, start_blitz_duel_run
-- - Extends cleanup_expired_retention_rows() to prune expired friend challenges

begin;

-- ==========================================================================
-- 1. public.friend_challenges table + indexes + RLS deny-by-default
-- ==========================================================================
create table if not exists public.friend_challenges (
  code text primary key
    check (code ~ '^[a-z0-9]{6,16}$'),
  game text not null
    check (game in ('speed_blitz', 'word_connections', 'sudoku', 'logic_grid')),
  seed_or_puzzle_id text not null
    check (char_length(btrim(seed_or_puzzle_id)) between 1 and 200),
  creator_user_id text
    references public."user"(id) on delete cascade,
  creator_display_name text not null
    check (char_length(btrim(creator_display_name)) between 1 and 60),
  creator_score integer not null
    check (creator_score >= 0),
  creator_metrics jsonb not null default '{}'::jsonb
    check (jsonb_typeof(creator_metrics) = 'object'),
  payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists friend_challenges_expires_at_idx
  on public.friend_challenges (expires_at);

create index if not exists friend_challenges_creator_user_idx
  on public.friend_challenges (creator_user_id, created_at desc)
  where (creator_user_id is not null);

alter table public.friend_challenges enable row level security;
revoke all privileges on table public.friend_challenges
  from public, anon, authenticated;

-- ==========================================================================
-- 2. create_friend_challenge & get_friend_challenge RPCs (service_role only)
-- ==========================================================================
create or replace function public.create_friend_challenge(
  p_code text,
  p_game text,
  p_seed_or_puzzle_id text,
  p_creator_user_id text,
  p_creator_display_name text,
  p_creator_score integer,
  p_creator_metrics jsonb default '{}'::jsonb,
  p_payload jsonb default '{}'::jsonb,
  p_expires_at timestamptz default (now() + interval '7 days')
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.friend_challenges%rowtype;
begin
  if p_code is null or p_code !~ '^[a-z0-9]{6,16}$' then
    raise exception 'INVALID_PAYLOAD: invalid challenge code';
  end if;

  if p_game is null or p_game not in ('speed_blitz', 'word_connections', 'sudoku', 'logic_grid') then
    raise exception 'INVALID_PAYLOAD: unsupported duel game';
  end if;

  if p_seed_or_puzzle_id is null or char_length(btrim(p_seed_or_puzzle_id)) = 0 then
    raise exception 'INVALID_PAYLOAD: seed_or_puzzle_id is required';
  end if;

  if p_creator_display_name is null or char_length(btrim(p_creator_display_name)) = 0 then
    raise exception 'INVALID_PAYLOAD: creator_display_name is required';
  end if;

  if p_creator_score is null or p_creator_score < 0 then
    raise exception 'INVALID_PAYLOAD: creator_score must be non-negative';
  end if;

  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'INVALID_PAYLOAD: expires_at must be in the future';
  end if;

  insert into public.friend_challenges (
    code,
    game,
    seed_or_puzzle_id,
    creator_user_id,
    creator_display_name,
    creator_score,
    creator_metrics,
    payload,
    expires_at
  )
  values (
    p_code,
    p_game,
    btrim(p_seed_or_puzzle_id),
    nullif(btrim(coalesce(p_creator_user_id, '')), ''),
    left(btrim(p_creator_display_name), 60),
    p_creator_score,
    coalesce(p_creator_metrics, '{}'::jsonb),
    coalesce(p_payload, '{}'::jsonb),
    p_expires_at
  )
  returning * into v_row;

  return jsonb_build_object(
    'code', v_row.code,
    'game', v_row.game,
    'seed_or_puzzle_id', v_row.seed_or_puzzle_id,
    'creator_display_name', v_row.creator_display_name,
    'creator_score', v_row.creator_score,
    'creator_metrics', v_row.creator_metrics,
    'created_at', v_row.created_at,
    'expires_at', v_row.expires_at
  );
end;
$$;

revoke all on function public.create_friend_challenge(text, text, text, text, text, integer, jsonb, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.create_friend_challenge(text, text, text, text, text, integer, jsonb, jsonb, timestamptz)
  to service_role;

create or replace function public.get_friend_challenge(
  p_code text
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'code', fc.code,
    'game', fc.game,
    'seed_or_puzzle_id', fc.seed_or_puzzle_id,
    'creator_display_name', fc.creator_display_name,
    'creator_score', fc.creator_score,
    'creator_metrics', fc.creator_metrics,
    'payload', fc.payload,
    'created_at', fc.created_at,
    'expires_at', fc.expires_at,
    'expired', (fc.expires_at <= now())
  )
  from public.friend_challenges fc
  where fc.code = p_code
  limit 1;
$$;

revoke all on function public.get_friend_challenge(text)
  from public, anon, authenticated;
grant execute on function public.get_friend_challenge(text)
  to service_role;

-- ==========================================================================
-- 3. Deterministic Blitz duel question lookup & run creation
-- ==========================================================================
create or replace function public.get_blitz_questions_by_ids(
  p_ids bigint[]
)
returns table (
  id bigint,
  tier smallint,
  payload jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_ids is null or coalesce(array_length(p_ids, 1), 0) = 0 or array_length(p_ids, 1) > 160 then
    raise exception 'INVALID_PAYLOAD: p_ids must contain between 1 and 160 question ids';
  end if;

  return query
  select
    q.id,
    q.tier,
    q.payload - 'a' - 'b' - 'op' - 'rule' - 'missingIndex' - 'termsCount' - 'categories' - 'cycle' - 'shownCount' as payload
  from unnest(p_ids) with ordinality as t(id, ord)
  join public.blitz_questions q on q.id = t.id
  where q.status = 'approved'
  order by t.ord asc;
end;
$$;

revoke all on function public.get_blitz_questions_by_ids(bigint[])
  from public, anon, authenticated;
grant execute on function public.get_blitz_questions_by_ids(bigint[])
  to service_role;

create or replace function public.start_blitz_duel_run(
  p_user_id text,
  p_week_start date,
  p_day_start_utc timestamptz,
  p_day_end_utc timestamptz,
  p_max_runs integer default 12,
  p_question_ids bigint[] default array[]::bigint[]
)
returns jsonb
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

  if p_question_ids is null
    or coalesce(array_length(p_question_ids, 1), 0) = 0
    or array_length(p_question_ids, 1) > 160 then
    raise exception 'INVALID_PAYLOAD: p_question_ids must contain between 1 and 160 question ids';
  end if;

  perform pg_advisory_xact_lock(hashtext('blitz_start:' || p_user_id));

  update public.blitz_runs
  set
    status = 'expired',
    closed_at = started_at + interval '10 minutes'
  where user_id = p_user_id
    and status = 'open'
    and now() > started_at + interval '10 minutes';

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

  with ordered as (
    select
      q.id,
      q.tier,
      q.payload - 'a' - 'b' - 'op' - 'rule' - 'missingIndex' - 'termsCount' - 'categories' - 'cycle' - 'shownCount' as public_payload,
      t.ord as seq
    from unnest(p_question_ids) with ordinality as t(id, ord)
    join public.blitz_questions q on q.id = t.id
    where q.status = 'approved'
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', ordered.id,
          'tier', ordered.tier,
          'payload', ordered.public_payload
        )
        order by ordered.seq
      ),
      '[]'::jsonb
    ),
    coalesce(array_agg(ordered.id order by ordered.seq), array[]::bigint[]),
    coalesce(bool_or(ordered.tier = 1), false),
    coalesce(bool_or(ordered.tier = 2), false),
    coalesce(bool_or(ordered.tier = 3), false)
  into v_questions, v_question_ids, v_has_t1, v_has_t2, v_has_t3
  from ordered;

  if not v_has_t1 or not v_has_t2 or not v_has_t3 or coalesce(array_length(v_question_ids, 1), 0) = 0 then
    raise exception 'PUZZLE_UNAVAILABLE: blitz duel questions unavailable';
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

revoke all on function public.start_blitz_duel_run(text, date, timestamptz, timestamptz, integer, bigint[])
  from public, anon, authenticated;
grant execute on function public.start_blitz_duel_run(text, date, timestamptz, timestamptz, integer, bigint[])
  to service_role;

-- ==========================================================================
-- 4. Prune expired friend_challenges on an hourly pg_cron schedule
-- ==========================================================================
create or replace function public.cleanup_expired_friend_challenges()
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_deleted integer := 0;
begin
  delete from public.friend_challenges
  where expires_at < now() - interval '1 day';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$fn$;

revoke all on function public.cleanup_expired_friend_challenges()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_friend_challenges()
  to service_role;

do $cron$
declare
  v_existing_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid
    into v_existing_job_id
    from cron.job
    where jobname = 'madarik_friend_challenges_cleanup'
    limit 1;

    if v_existing_job_id is not null then
      perform cron.unschedule(v_existing_job_id);
    end if;

    perform cron.schedule(
      'madarik_friend_challenges_cleanup',
      '23 * * * *',
      'select public.cleanup_expired_friend_challenges();'
    );
  end if;
end $cron$;

commit;
