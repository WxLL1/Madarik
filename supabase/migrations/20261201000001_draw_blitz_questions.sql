-- C2.1: Bounded per-tier Speed Blitz question draw (PRD §5.16, §7).
-- Adds a partial covering index over approved rows for Index-Only Scans and
-- creates public.draw_blitz_questions(p_t1, p_t2, p_t3), a service_role-only
-- SECURITY DEFINER RPC that samples at most 160 approved rows across the three
-- tiers without returning the answer column.

begin;

create index if not exists blitz_questions_approved_covering_idx
  on public.blitz_questions (tier)
  include (id, payload)
  where status = 'approved';

create or replace function public.draw_blitz_questions(
  p_t1 integer,
  p_t2 integer,
  p_t3 integer
) returns table (
  id bigint,
  tier smallint,
  payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_t1 is null or p_t2 is null or p_t3 is null
    or p_t1 < 0 or p_t2 < 0 or p_t3 < 0 then
    raise exception 'INVALID_PAYLOAD: tier limits must be non-negative integers';
  end if;

  if p_t1 + p_t2 + p_t3 > 160 then
    raise exception 'INVALID_PAYLOAD: total blitz draw cannot exceed 160 questions';
  end if;

  return query
  select t1.id, t1.tier, t1.payload
  from (
    select q.id, q.tier, q.payload
    from public.blitz_questions q
    where q.tier = 1 and q.status = 'approved'
    order by random()
    limit p_t1
  ) t1
  union all
  select t2.id, t2.tier, t2.payload
  from (
    select q.id, q.tier, q.payload
    from public.blitz_questions q
    where q.tier = 2 and q.status = 'approved'
    order by random()
    limit p_t2
  ) t2
  union all
  select t3.id, t3.tier, t3.payload
  from (
    select q.id, q.tier, q.payload
    from public.blitz_questions q
    where q.tier = 3 and q.status = 'approved'
    order by random()
    limit p_t3
  ) t3;
end;
$$;

revoke execute on function public.draw_blitz_questions(integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.draw_blitz_questions(integer, integer, integer)
  to service_role;

commit;
