-- Reconciles the Better Auth tables with what better-auth@1.7 expects.
--
-- A previous uncommitted attempt (remote migrations 20261126140914+) created
-- user/session/account/verification with snake_case columns. Better Auth 1.7
-- writes camelCase columns and its runtime schema validation rejects the old
-- shape. All four tables were verified empty (0 rows) on 2026-11-27, so they
-- are dropped and recreated from the reviewed CLI generate output
-- (npx auth@latest generate, folded into a fresh-database create).
--
-- Dropping "user" also drops the app-table foreign keys that reference it;
-- they are re-added at the end of this migration.

begin;

drop table if exists public."rateLimit";
drop table if exists public."verification";
drop table if exists public."account";
drop table if exists public."session";
drop table if exists public."user" cascade;

create table public."user" (
  "id" text not null primary key,
  "name" text not null,
  "email" text not null unique,
  "emailVerified" boolean default false not null,
  "image" text,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz default CURRENT_TIMESTAMP not null
);

create table public."session" (
  "id" text not null primary key,
  "expiresAt" timestamptz not null,
  "token" text not null unique,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references public."user" ("id") on delete cascade
);

create index "session_userId_idx" on public."session" ("userId");

create table public."account" (
  "id" text not null primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references public."user" ("id") on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz not null
);

create index "account_userId_idx" on public."account" ("userId");

create table public."verification" (
  "id" text not null primary key,
  "identifier" text not null,
  "value" text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz default CURRENT_TIMESTAMP not null
);

create index "verification_identifier_idx" on public."verification" ("identifier");

-- Backs Better Auth rate limiting with the database (P1.4): memory storage
-- resets on every serverless instance.
create table public."rateLimit" (
  "id" text not null primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null
);

-- Re-add the app-table foreign keys dropped with the old "user" table.
alter table public.game_results
  add constraint game_results_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

alter table public.game_progress
  add constraint game_progress_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

alter table public.daily_challenge_completions
  add constraint daily_challenge_completions_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

alter table public.user_milestones
  add constraint user_milestones_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

alter table public.user_achievements
  add constraint user_achievements_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

alter table public.user_stats
  add constraint user_stats_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

alter table public.blitz_runs
  add constraint blitz_runs_user_id_fkey
  foreign key (user_id) references public."user" ("id") on delete cascade;

commit;
