-- C3.4: Optimize GET /api/games/logic/next catalog and solved lookup (PRD §5.13, §7).
-- Replaces full-bank JSONB payload transfers with a lightweight SECURITY DEFINER
-- catalog RPC backed by partial covering expression indexes on logic_puzzles
-- and game_results.

create index if not exists logic_puzzles_approved_catalog_idx
  on public.logic_puzzles (size, id, ((payload ->> 'title')))
  where status = 'approved';

create index if not exists game_results_logic_user_puzzle_idx
  on public.game_results (user_id, ((payload ->> 'puzzle_id')))
  where game = 'logic_grid' and (payload ? 'puzzle_id');

create or replace function public.get_logic_catalog(
  p_user_id text default null
)
returns table (
  id bigint,
  size smallint,
  title text,
  solved boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    lp.id,
    lp.size,
    lp.payload ->> 'title' as title,
    case
      when p_user_id is null or btrim(p_user_id) = '' then false
      else exists (
        select 1
        from public.game_results gr
        where gr.user_id = p_user_id
          and gr.game = 'logic_grid'
          and gr.payload ? 'puzzle_id'
          and (gr.payload ->> 'puzzle_id') = lp.id::text
      )
    end as solved
  from public.logic_puzzles lp
  where lp.status = 'approved'
    and (lp.payload ->> 'title') is not null
    and length(btrim(lp.payload ->> 'title')) > 0
  order by lp.size asc, lp.id asc;
$$;

revoke all on function public.get_logic_catalog(text) from public, anon, authenticated;
grant execute on function public.get_logic_catalog(text) to service_role;
