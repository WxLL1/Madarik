-- E3.4: Add index on events (event, created_at) for PRD §3 KPI analytics queries.

create index if not exists events_event_created_at_idx
  on public.events (event, created_at);
