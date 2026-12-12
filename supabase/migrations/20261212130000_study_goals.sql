-- One target date per user; the Dashboard shows the weekly pace
create table if not exists public.study_goals (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  target_date date not null,
  start_date date not null default current_date,
  start_done int not null default 0 check (start_done >= 0),
  check (target_date > start_date)
);
alter table public.study_goals enable row level security;
revoke all on public.study_goals from anon;
drop policy if exists "own study goal" on public.study_goals;
create policy "own study goal" on public.study_goals for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "mfa required" on public.study_goals;
create policy "mfa required" on public.study_goals as restrictive for all to authenticated
  using ((select mfa_ok())) with check ((select mfa_ok()));
