-- Accounts, sessions and request limits for services/api. Safe to run more than once.
-- Supabase's Data API only serves the schemas it is told to expose, and this is not one of them.
-- Its anon and authenticated roles get no privileges here, and row level security has no policies,
-- so only the server's own database connection can read these tables.
create schema if not exists starweave;

create table if not exists starweave.users (
  name text primary key,
  salt text not null,
  password text not null,
  created timestamptz not null default now()
);

create table if not exists starweave.sessions (
  hash text primary key,
  name text not null references starweave.users (name) on delete cascade,
  expires timestamptz not null
);
create index if not exists sessions_name on starweave.sessions (name);
create index if not exists sessions_expires on starweave.sessions (expires);

create table if not exists starweave.limits (
  key text primary key,
  count integer not null,
  expires timestamptz not null
);
create index if not exists limits_expires on starweave.limits (expires);

alter table starweave.users enable row level security;
alter table starweave.sessions enable row level security;
alter table starweave.limits enable row level security;
