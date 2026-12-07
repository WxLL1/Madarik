-- E1.6 (Part 1/3): Schema additions, XP leaderboard tie-break index, and
-- cleanup of expired open Speed Blitz runs.

begin;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_stats'
      and column_name = 'xp_updated_at'
  ) then
    alter table public.user_stats
      add column xp_updated_at timestamptz not null default now();

    update public.user_stats us
    set xp_updated_at = coalesce(
      (
        select max(gr.created_at)
        from public.game_results gr
        where gr.user_id = us.user_id
          and gr.xp_awarded > 0
      ),
      us.updated_at
    );
  end if;
end $$;

drop index if exists public.user_stats_xp_leaderboard_idx;
create index if not exists user_stats_xp_leaderboard_idx
  on public.user_stats (total_xp desc, xp_updated_at asc)
  where total_xp > 0;

alter table public.game_results
  add column if not exists source text not null default 'gameplay';

alter table public.game_results
  drop constraint if exists game_results_source_check;

alter table public.game_results
  add constraint game_results_source_check
  check (source in ('gameplay', 'import'));

alter table public.blitz_runs
  drop constraint if exists blitz_runs_status_check;

alter table public.blitz_runs
  add constraint blitz_runs_status_check
  check (status in ('open', 'closed', 'expired'));

update public.blitz_runs
set
  status = 'expired',
  closed_at = started_at + interval '10 minutes'
where status = 'open'
  and now() > started_at + interval '10 minutes';

commit;
