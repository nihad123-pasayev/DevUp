-- Freelance client jobs in the simulator. A job is rebuilt from field + seed + template, so only these parameters and the submission are stored.
create table if not exists public.freelance_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  field text not null,
  week_start date not null,
  slot int not null,
  seed bigint not null,
  tpl int not null,
  kind text not null,
  title text not null,
  client_name text not null,
  status text not null default 'open',
  accepted_at timestamptz not null default now(),
  submitted_at timestamptz,
  code text,
  passed int,
  total int,
  coins int,
  rep int,
  unique (user_id, week_start, slot)
);
create index if not exists freelance_jobs_user on public.freelance_jobs (user_id, accepted_at desc);
alter table public.freelance_jobs enable row level security;
revoke all on public.freelance_jobs from anon, authenticated;
