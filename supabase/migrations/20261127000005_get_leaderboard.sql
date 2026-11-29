-- The §5.11 fixed-condition leaderboards: one read-only function serving the
-- top-20 rows per game/category so the per-user aggregation (best accuracy,
-- solve counts) happens in SQL, not over unbounded PostgREST result sets.
-- One row per user, and ties break to the earliest time the best value was
-- achieved (PRD §5.11). The route computes the Riyadh week_start through the
-- tested lib helper; the function re-verifies it against the database clock
-- like record_game_result does for platform_day.

create or replace function public.get_leaderboard(
  p_game text,
  p_category text,
  p_week_start date
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_rows jsonb;
begin
  if p_game not in (
    'matrix', 'sudoku', 'logic_grid', 'n_back', 'reverse_recall', 'speed_blitz'
  ) then
    raise exception 'INVALID_RESULT: game "%" has no leaderboard', p_game;
  end if;

  v_today := (now() at time zone 'Asia/Riyadh')::date;

  case p_game
    when 'speed_blitz' then
      -- Weekly window Sunday 00:00 → Saturday 24:00 Asia/Riyadh (§5.11):
      -- each player's best closed run this week, ties to the earliest close.
      if p_week_start is distinct from v_today - extract(dow from v_today)::int then
        raise exception 'INVALID_RESULT: week_start must be the current Asia/Riyadh week start';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select best."userId", best."displayName", best.value, best."achievedAt"
        from (
          select distinct on (b.user_id)
            b.user_id as "userId",
            coalesce(pr.display_name, u.name) as "displayName",
            b.score as value,
            b.closed_at as "achievedAt"
          from public.blitz_runs b
          join public."user" u on u.id = b.user_id
          left join public.profiles pr on pr.id = b.user_id
          where b.week_start = p_week_start
            and b.status = 'closed'
          order by b.user_id, b.score desc, b.closed_at asc
        ) best
        order by best.value desc, best."achievedAt" asc
        limit 20
      ) x;

    when 'matrix' then
      if p_category is not null then
        raise exception 'INVALID_RESULT: game "matrix" takes no category';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select best."userId", best."displayName", best.value, best."achievedAt"
        from (
          select distinct on (gr.user_id)
            gr.user_id as "userId",
            coalesce(pr.display_name, u.name) as "displayName",
            gr.score as value,
            gr.created_at as "achievedAt"
          from public.game_results gr
          join public."user" u on u.id = gr.user_id
          left join public.profiles pr on pr.id = gr.user_id
          where gr.game = 'matrix' and gr.score > 0
          order by gr.user_id, gr.score desc, gr.created_at asc
        ) best
        order by best.value desc, best."achievedAt" asc
        limit 20
      ) x;

    when 'reverse_recall' then
      if p_category is not null then
        raise exception 'INVALID_RESULT: game "reverse_recall" takes no category';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select best."userId", best."displayName", best.value, best."achievedAt"
        from (
          select distinct on (gr.user_id)
            gr.user_id as "userId",
            coalesce(pr.display_name, u.name) as "displayName",
            gr.score as value,
            gr.created_at as "achievedAt"
          from public.game_results gr
          join public."user" u on u.id = gr.user_id
          left join public.profiles pr on pr.id = gr.user_id
          where gr.game = 'reverse_recall' and gr.score > 0
          order by gr.user_id, gr.score desc, gr.created_at asc
        ) best
        order by best.value desc, best."achievedAt" asc
        limit 20
      ) x;

    when 'n_back' then
      -- 2-Back and 3-Back are separate boards (§5.11); the metric is the best
      -- session accuracy with at least 10 decisions, ties to the earliest time
      -- that accuracy was reached.
      if coalesce(p_category, '') not in ('2', '3') then
        raise exception 'INVALID_RESULT: n_back category must be 2 or 3';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select best."userId", best."displayName", best.value, best."achievedAt"
        from (
          select distinct on (gr.user_id)
            gr.user_id as "userId",
            coalesce(pr.display_name, u.name) as "displayName",
            (gr.payload ->> 'accuracy')::numeric as value,
            gr.created_at as "achievedAt"
          from public.game_results gr
          join public."user" u on u.id = gr.user_id
          left join public.profiles pr on pr.id = gr.user_id
          where gr.game = 'n_back'
            and gr.mode = p_category
            and (gr.payload ->> 'decisions')::int >= 10
          order by gr.user_id, (gr.payload ->> 'accuracy')::numeric desc,
            gr.created_at asc
        ) best
        order by best.value desc, best."achievedAt" asc
        limit 20
      ) x;

    when 'sudoku' then
      -- Per grid size: most puzzles solved (§5.11), ties to the earliest time
      -- the player reached their total.
      if coalesce(p_category, '') not in ('4', '6', '9') then
        raise exception 'INVALID_RESULT: sudoku category must be 4, 6, or 9';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select
          gr.user_id as "userId",
          coalesce(pr.display_name, u.name) as "displayName",
          count(*)::int as value,
          max(gr.created_at) as "achievedAt"
        from public.game_results gr
        join public."user" u on u.id = gr.user_id
        left join public.profiles pr on pr.id = gr.user_id
        where gr.game = 'sudoku' and gr.mode = p_category
        group by gr.user_id, coalesce(pr.display_name, u.name)
        order by 3 desc, 4 asc
        limit 20
      ) x;

    when 'logic_grid' then
      if coalesce(p_category, '') not in ('3', '4') then
        raise exception 'INVALID_RESULT: logic_grid category must be 3 or 4';
      end if;
      select coalesce(
        jsonb_agg(to_jsonb(x) order by x.value desc, x."achievedAt" asc),
        '[]'::jsonb
      )
      into v_rows
      from (
        select
          gr.user_id as "userId",
          coalesce(pr.display_name, u.name) as "displayName",
          count(*)::int as value,
          max(gr.created_at) as "achievedAt"
        from public.game_results gr
        join public."user" u on u.id = gr.user_id
        left join public.profiles pr on pr.id = gr.user_id
        where gr.game = 'logic_grid' and gr.mode = p_category
        group by gr.user_id, coalesce(pr.display_name, u.name)
        order by 3 desc, 4 asc
        limit 20
      ) x;

    else
      raise exception 'INVALID_RESULT: game "%" has no leaderboard', p_game;
  end case;

  return v_rows;
end;
$$;

-- Server routes reach this function through the service-role client; the API
-- keys must never execute it (same boundary as the progression functions).
revoke execute on function public.get_leaderboard(text, text, date)
  from public, anon, authenticated;
grant execute on function public.get_leaderboard(text, text, date)
  to service_role;
