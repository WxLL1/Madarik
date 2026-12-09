-- Milestone E9.4: Personal Performance Dashboard ("You vs. Past You")
-- Extends get_me_summary(p_user text, p_today date) with:
-- - recent_days: 90-day active platform_day history (day, plays, xp)
-- - game_averages: per-game averages (avg_time_ms, avg_score, avg_accuracy)

create or replace function public.get_me_summary(p_user text, p_today date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if btrim(coalesce(p_user, '')) = '' then
    raise exception 'INVALID_PAYLOAD: p_user is required';
  end if;

  return (
    select jsonb_build_object(
      'profile', (
        select to_jsonb(p)
        from (
          select display_name, timezone
          from public.profiles
          where id = p_user
        ) p
      ),
      'stats', (
        select to_jsonb(s)
        from (
          select
            total_xp,
            xp_today,
            xp_day,
            current_streak,
            best_streak,
            streak_last_day,
            freezes_available
          from public.user_stats
          where user_id = p_user
        ) s
      ),
      'progress', coalesce(
        (
          select jsonb_agg(to_jsonb(gp) order by gp.game)
          from (
            select game, best_level, best_score, best_length, solves, plays, unlocked
            from public.game_progress
            where user_id = p_user
          ) gp
        ),
        '[]'::jsonb
      ),
      'achievements', coalesce(
        (
          select jsonb_agg(to_jsonb(a) order by a.key)
          from (
            select key, title, description
            from public.achievements
          ) a
        ),
        '[]'::jsonb
      ),
      'unlocked', coalesce(
        (
          select jsonb_agg(to_jsonb(ua) order by ua.unlocked_at)
          from (
            select achievement_key, unlocked_at
            from public.user_achievements
            where user_id = p_user
          ) ua
        ),
        '[]'::jsonb
      ),
      'challenge_completed', exists (
        select 1
        from public.daily_challenge_completions
        where user_id = p_user
          and challenge_date = p_today
      ),
      'recent_days', coalesce(
        (
          select jsonb_agg(to_jsonb(rd) order by rd.day)
          from (
            select
              gr.platform_day::text as day,
              count(*)::integer as plays,
              coalesce(sum(gr.xp_awarded), 0)::integer as xp
            from public.game_results gr
            where gr.user_id = p_user
              and gr.platform_day >= (p_today - 89)
              and gr.platform_day <= p_today
            group by gr.platform_day
          ) rd
        ),
        '[]'::jsonb
      ),
      'game_averages', coalesce(
        (
          select jsonb_agg(to_jsonb(ga) order by ga.game)
          from (
            select
              gr.game,
              count(*)::integer as plays,
              round(avg(
                case
                  when (gr.payload ? 'elapsed_ms') and (gr.payload ->> 'elapsed_ms') ~ '^\d+(\.\d+)?$'
                    then (gr.payload ->> 'elapsed_ms')::numeric
                  else null
                end
              ))::integer as avg_time_ms,
              round(avg(
                case
                  when gr.game in ('matrix', 'reverse_recall', 'speed_blitz', 'daily_puzzle')
                    then gr.score::numeric
                  else null
                end
              ), 1) as avg_score,
              round(avg(
                case
                  when gr.game = 'n_back'
                    and (gr.payload ? 'accuracy')
                    and (gr.payload ->> 'accuracy') ~ '^\d+(\.\d+)?$'
                    then (gr.payload ->> 'accuracy')::numeric
                  when gr.game = 'speed_blitz'
                    and (gr.payload ? 'correct')
                    and (gr.payload ? 'wrong')
                    and (gr.payload ->> 'correct') ~ '^\d+$'
                    and (gr.payload ->> 'wrong') ~ '^\d+$'
                    and ((gr.payload ->> 'correct')::numeric + (gr.payload ->> 'wrong')::numeric) > 0
                    then ((gr.payload ->> 'correct')::numeric * 100.0) / ((gr.payload ->> 'correct')::numeric + (gr.payload ->> 'wrong')::numeric)
                  when gr.game = 'word_connections' and (gr.payload ? 'outcome')
                    then case when gr.payload ->> 'outcome' = 'won' then 100.0 else 0.0 end
                  else null
                end
              ), 1) as avg_accuracy
            from public.game_results gr
            where gr.user_id = p_user
            group by gr.game
          ) ga
        ),
        '[]'::jsonb
      )
    )
  );
end;
$fn$;

revoke all on function public.get_me_summary(text, date)
  from public, anon, authenticated;
grant execute on function public.get_me_summary(text, date)
  to service_role;
