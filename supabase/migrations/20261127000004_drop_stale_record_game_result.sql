-- The P1.3 alignment migration (20261127084907) tried to drop the stale
-- 10-argument record_game_result — it takes p_xp from the caller, violating
-- PRD §5.7 — but used a wrong argument order, so its
-- "drop function if exists" was a silent no-op and the stale function remained
-- alongside the P2.2 function. This drops it by its real signature
-- (user, game, platform_day, category, score, payload, xp, streak,
-- challenge_date, progress — migration 20261126140940).

drop function if exists public.record_game_result(
  text, text, date, text, integer, jsonb, integer, jsonb, date, jsonb
);
