-- Text highlights in lesson theory: each user sees and edits only their own
create table if not exists public.lesson_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  start_pos int not null check (start_pos >= 0),
  end_pos int not null,
  quote text not null check (char_length(quote) between 1 and 20000),
  color text not null check (color in ('yellow', 'green', 'blue', 'pink')),
  created_at timestamptz not null default now(),
  check (end_pos > start_pos)
);
create index if not exists lesson_highlights_user_lesson_idx on public.lesson_highlights (user_id, lesson_id);
create index if not exists lesson_highlights_lesson_idx on public.lesson_highlights (lesson_id);
alter table public.lesson_highlights enable row level security;
revoke all on public.lesson_highlights from anon;
create policy "own highlights" on public.lesson_highlights for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mfa required" on public.lesson_highlights as restrictive for all to authenticated
  using ((select mfa_ok())) with check ((select mfa_ok()));
