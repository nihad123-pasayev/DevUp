-- DevBot: the user's own on/off switch and the robot's name.
create table if not exists public.devbot_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  name text check (name is null or char_length(name) <= 20),
  updated_at timestamptz not null default now()
);
alter table public.devbot_prefs enable row level security;
revoke all on public.devbot_prefs from anon, authenticated;
grant select, insert, update on public.devbot_prefs to authenticated;
create policy "own devbot prefs" on public.devbot_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mfa required" on public.devbot_prefs as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
