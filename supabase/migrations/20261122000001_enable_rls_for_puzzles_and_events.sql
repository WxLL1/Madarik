begin;

-- No RLS policies are created intentionally: API roles must not read or write
-- either table directly. The service_role bypasses RLS for server-only routes.
alter table public.puzzles enable row level security;
alter table public.events enable row level security;

-- Revoke table privileges as a second boundary in addition to deny-by-default
-- RLS. PUBLIC covers every role; anon and authenticated are listed explicitly
-- because they are the roles exposed through Supabase API keys.
revoke all privileges on table public.puzzles from public, anon, authenticated;
revoke all privileges on table public.events from public, anon, authenticated;

-- The identity sequence is not part of the public API either.
revoke all privileges on sequence public.events_id_seq
  from public, anon, authenticated;

-- RLS bypass does not replace object privileges. Keep the two server operations
-- used by M4 explicit without opening any access to API public roles.
grant select on table public.puzzles to service_role;
grant insert on table public.events to service_role;
grant usage on sequence public.events_id_seq to service_role;

commit;
