-- SOC Center (Cybersecurity simulator): generated incident cases. The answer key never leaves the server.
create table if not exists public.soc_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tier int not null,
  view jsonb not null,
  key jsonb not null,
  created_at timestamptz not null default now(),
  graded_at timestamptz,
  score int, rep int, coins int
);
create index if not exists soc_cases_user on public.soc_cases (user_id, created_at desc);
alter table public.soc_cases enable row level security;
revoke all on public.soc_cases from anon, authenticated;
