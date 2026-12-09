-- Milestone E9.2: Private Leagues / Clubs (/leagues)
-- - Adds public.leagues & public.league_members with RLS deny-by-default and revoked API roles
-- - Enforces max 30 members per league under FOR UPDATE lock
-- - Adds server-only RPCs: create_private_league, join_private_league,
--   leave_private_league, get_user_leagues, get_league_leaderboards

begin;

-- ==========================================================================
-- 1. public.leagues & public.league_members + RLS deny-by-default
-- ==========================================================================
create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (char_length(btrim(name)) between 2 and 40),
  invite_code text unique not null
    check (invite_code ~ '^[A-Z0-9]{6,12}$'),
  creator_user_id text not null
    references public."user"(id) on delete cascade,
  max_members integer not null default 30
    check (max_members = 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.league_members (
  league_id uuid not null
    references public.leagues(id) on delete cascade,
  user_id text not null
    references public."user"(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);

create index if not exists league_members_user_joined_idx
  on public.league_members (user_id, joined_at desc);

create index if not exists leagues_creator_idx
  on public.leagues (creator_user_id);

alter table public.leagues enable row level security;
revoke all privileges on table public.leagues
  from public, anon, authenticated;

alter table public.league_members enable row level security;
revoke all privileges on table public.league_members
  from public, anon, authenticated;

-- ==========================================================================
-- 2. Private league lifecycle RPCs (service_role only)
-- ==========================================================================
create or replace function public.create_private_league(
  p_user_id text,
  p_name text,
  p_invite_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_clean_name text;
  v_clean_code text;
  v_user_count integer := 0;
  v_league public.leagues%rowtype;
begin
  if p_user_id is null or length(btrim(p_user_id)) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user_id is required';
  end if;

  v_clean_name := btrim(coalesce(p_name, ''));
  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 40 then
    raise exception 'INVALID_PAYLOAD: league name must be 2..40 characters';
  end if;

  v_clean_code := upper(btrim(coalesce(p_invite_code, '')));
  if v_clean_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'INVALID_PAYLOAD: invite code must be 6..12 uppercase alphanumeric chars';
  end if;

  perform pg_advisory_xact_lock(hashtext('league_membership:' || p_user_id));

  select count(*)::int
  into v_user_count
  from public.league_members lm
  where lm.user_id = p_user_id;

  if v_user_count >= 10 then
    raise exception 'LEAGUE_USER_LIMIT: user cannot join more than 10 leagues';
  end if;

  insert into public.leagues (name, invite_code, creator_user_id, max_members)
  values (v_clean_name, v_clean_code, p_user_id, 30)
  returning * into v_league;

  insert into public.league_members (league_id, user_id, role)
  values (v_league.id, p_user_id, 'owner');

  return jsonb_build_object(
    'id', v_league.id,
    'name', v_league.name,
    'inviteCode', v_league.invite_code,
    'role', 'owner',
    'memberCount', 1,
    'maxMembers', v_league.max_members,
    'createdAt', v_league.created_at
  );
end;
$fn$;

revoke all on function public.create_private_league(text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_private_league(text, text, text)
  to service_role;

create or replace function public.join_private_league(
  p_user_id text,
  p_invite_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_clean_code text;
  v_league public.leagues%rowtype;
  v_existing_role text;
  v_user_count integer := 0;
  v_member_count integer := 0;
begin
  if p_user_id is null or length(btrim(p_user_id)) = 0 then
    raise exception 'INVALID_PAYLOAD: p_user_id is required';
  end if;

  v_clean_code := upper(btrim(coalesce(p_invite_code, '')));
  if v_clean_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'INVALID_PAYLOAD: invalid invite code';
  end if;

  select *
  into v_league
  from public.leagues l
  where l.invite_code = v_clean_code
  for update;

  if not found then
    raise exception 'LEAGUE_NOT_FOUND: league invite code not found';
  end if;

  select lm.role
  into v_existing_role
  from public.league_members lm
  where lm.league_id = v_league.id
    and lm.user_id = p_user_id;

  select count(*)::int
  into v_member_count
  from public.league_members lm
  where lm.league_id = v_league.id;

  if v_existing_role is not null then
    return jsonb_build_object(
      'id', v_league.id,
      'name', v_league.name,
      'inviteCode', v_league.invite_code,
      'role', v_existing_role,
      'memberCount', v_member_count,
      'maxMembers', v_league.max_members,
      'createdAt', v_league.created_at,
      'alreadyMember', true
    );
  end if;

  perform pg_advisory_xact_lock(hashtext('league_membership:' || p_user_id));

  select count(*)::int
  into v_user_count
  from public.league_members lm
  where lm.user_id = p_user_id;

  if v_user_count >= 10 then
    raise exception 'LEAGUE_USER_LIMIT: user cannot join more than 10 leagues';
  end if;

  if v_member_count >= v_league.max_members then
    raise exception 'LEAGUE_FULL: league has reached maximum member capacity';
  end if;

  insert into public.league_members (league_id, user_id, role)
  values (v_league.id, p_user_id, 'member');

  return jsonb_build_object(
    'id', v_league.id,
    'name', v_league.name,
    'inviteCode', v_league.invite_code,
    'role', 'member',
    'memberCount', v_member_count + 1,
    'maxMembers', v_league.max_members,
    'createdAt', v_league.created_at,
    'alreadyMember', false
  );
end;
$fn$;

revoke all on function public.join_private_league(text, text)
  from public, anon, authenticated;
grant execute on function public.join_private_league(text, text)
  to service_role;

create or replace function public.leave_private_league(
  p_user_id text,
  p_league_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_league public.leagues%rowtype;
  v_deleted_role text;
  v_next_owner text;
begin
  if p_user_id is null or length(btrim(p_user_id)) = 0 or p_league_id is null then
    raise exception 'INVALID_PAYLOAD: user_id and league_id are required';
  end if;

  select *
  into v_league
  from public.leagues l
  where l.id = p_league_id
  for update;

  if not found then
    raise exception 'LEAGUE_NOT_FOUND: league not found';
  end if;

  delete from public.league_members lm
  where lm.league_id = p_league_id
    and lm.user_id = p_user_id
  returning lm.role into v_deleted_role;

  if v_deleted_role is null then
    raise exception 'LEAGUE_NOT_FOUND: user is not a member of this league';
  end if;

  select lm.user_id
  into v_next_owner
  from public.league_members lm
  where lm.league_id = p_league_id
  order by lm.joined_at asc
  limit 1;

  if v_next_owner is null then
    delete from public.leagues where id = p_league_id;
    return jsonb_build_object('left', true, 'leagueDeleted', true);
  end if;

  if v_deleted_role = 'owner' then
    update public.league_members
    set role = 'owner'
    where league_id = p_league_id
      and user_id = v_next_owner;
  end if;

  return jsonb_build_object('left', true, 'leagueDeleted', false);
end;
$fn$;

revoke all on function public.leave_private_league(text, uuid)
  from public, anon, authenticated;
grant execute on function public.leave_private_league(text, uuid)
  to service_role;

create or replace function public.get_user_leagues(
  p_user_id text
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(
    jsonb_agg(to_jsonb(row_data) order by row_data."createdAt" desc),
    '[]'::jsonb
  )
  from (
    select
      l.id,
      l.name,
      l.invite_code as "inviteCode",
      my_m.role,
      (
        select count(*)::int
        from public.league_members cnt
        where cnt.league_id = l.id
      ) as "memberCount",
      l.max_members as "maxMembers",
      l.created_at as "createdAt"
    from public.league_members my_m
    join public.leagues l on l.id = my_m.league_id
    where my_m.user_id = p_user_id
  ) row_data;
$fn$;

revoke all on function public.get_user_leagues(text)
  from public, anon, authenticated;
grant execute on function public.get_user_leagues(text)
  to service_role;

create or replace function public.get_league_leaderboards(
  p_user_id text,
  p_league_id uuid,
  p_today date,
  p_week_start date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_league public.leagues%rowtype;
  v_my_role text;
  v_member_count integer := 0;
  v_blitz_rows jsonb;
  v_daily_rows jsonb;
begin
  if p_user_id is null or length(btrim(p_user_id)) = 0 or p_league_id is null then
    raise exception 'INVALID_PAYLOAD: p_user_id and p_league_id are required';
  end if;

  select *
  into v_league
  from public.leagues l
  where l.id = p_league_id;

  if not found then
    raise exception 'LEAGUE_NOT_FOUND: league not found';
  end if;

  select lm.role
  into v_my_role
  from public.league_members lm
  where lm.league_id = p_league_id
    and lm.user_id = p_user_id;

  if v_my_role is null then
    raise exception 'LEAGUE_FORBIDDEN: caller is not a member of this league';
  end if;

  select count(*)::int
  into v_member_count
  from public.league_members lm
  where lm.league_id = p_league_id;

  with members as (
    select
      lm.user_id,
      lm.role,
      coalesce(pr.display_name, u.name) as display_name,
      (lm.user_id = p_user_id) as is_self,
      lm.joined_at
    from public.league_members lm
    join public."user" u on u.id = lm.user_id
    left join public.profiles pr on pr.id = lm.user_id
    where lm.league_id = p_league_id
  ),
  best_blitz as (
    select distinct on (b.user_id)
      b.user_id,
      b.score,
      b.max_combo,
      b.closed_at
    from public.blitz_runs b
    join members m on m.user_id = b.user_id
    where b.week_start = p_week_start
      and b.status = 'closed'
    order by b.user_id, b.score desc, b.closed_at asc
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'displayName', m.display_name,
        'isSelf', m.is_self,
        'role', m.role,
        'score', bb.score,
        'maxCombo', bb.max_combo,
        'achievedAt', bb.closed_at
      )
      order by
        (bb.score is null) asc,
        bb.score desc nulls last,
        bb.closed_at asc nulls last,
        m.joined_at asc
    ),
    '[]'::jsonb
  )
  into v_blitz_rows
  from members m
  left join best_blitz bb on bb.user_id = m.user_id;

  with members as (
    select
      lm.user_id,
      lm.role,
      coalesce(pr.display_name, u.name) as display_name,
      (lm.user_id = p_user_id) as is_self,
      lm.joined_at
    from public.league_members lm
    join public."user" u on u.id = lm.user_id
    left join public.profiles pr on pr.id = lm.user_id
    where lm.league_id = p_league_id
  ),
  today_daily as (
    select distinct on (gr.user_id)
      gr.user_id,
      coalesce((gr.payload ->> 'stages_passed')::int, gr.score) as stages_passed,
      coalesce((gr.payload ->> 'total_mistakes')::int, 0) as total_mistakes,
      case
        when (gr.payload ->> 'elapsed_ms') ~ '^[0-9]+$' then (gr.payload ->> 'elapsed_ms')::int
        else null
      end as elapsed_ms,
      gr.created_at
    from public.game_results gr
    join members m on m.user_id = gr.user_id
    where gr.game = 'daily_puzzle'
      and gr.platform_day = p_today
    order by gr.user_id, gr.created_at asc
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'displayName', m.display_name,
        'isSelf', m.is_self,
        'role', m.role,
        'played', (td.user_id is not null),
        'stagesPassed', td.stages_passed,
        'totalMistakes', td.total_mistakes,
        'elapsedMs', td.elapsed_ms,
        'achievedAt', td.created_at
      )
      order by
        (td.user_id is null) asc,
        td.stages_passed desc nulls last,
        td.total_mistakes asc nulls last,
        td.elapsed_ms asc nulls last,
        td.created_at asc nulls last,
        m.joined_at asc
    ),
    '[]'::jsonb
  )
  into v_daily_rows
  from members m
  left join today_daily td on td.user_id = m.user_id;

  return jsonb_build_object(
    'league', jsonb_build_object(
      'id', v_league.id,
      'name', v_league.name,
      'inviteCode', v_league.invite_code,
      'role', v_my_role,
      'memberCount', v_member_count,
      'maxMembers', v_league.max_members,
      'createdAt', v_league.created_at
    ),
    'speedBlitz', v_blitz_rows,
    'dailyPuzzle', v_daily_rows
  );
end;
$fn$;

revoke all on function public.get_league_leaderboards(text, uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.get_league_leaderboards(text, uuid, date, date)
  to service_role;

commit;
