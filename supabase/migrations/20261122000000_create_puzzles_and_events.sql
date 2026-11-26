begin;

create table public.puzzles (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  payload jsonb not null,
  status text not null default 'draft',
  publish_date date,
  created_at timestamptz not null default now(),
  constraint puzzles_status_check check (status in ('draft', 'approved'))
);

-- PostgreSQL unique indexes allow multiple NULL publication dates for drafts.
create unique index puzzles_publish_date_unique_idx
  on public.puzzles (publish_date);

create table public.events (
  id bigint generated always as identity primary key,
  anon_id uuid not null,
  event text not null,
  props jsonb not null default '{}'::jsonb,
  puzzle_date date,
  created_at timestamptz not null default now()
);

-- Supports per-anonymous-user event history and retention queries.
create index events_anon_id_created_at_idx
  on public.events (anon_id, created_at);

commit;
