-- Lesson rating (one vote per user and lesson) and "report a mistake"
create table if not exists public.lesson_votes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  helpful boolean not null,
  comment text check (char_length(comment) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
alter table public.lesson_votes enable row level security;
revoke all on public.lesson_votes from anon;
drop policy if exists "own vote" on public.lesson_votes;
create policy "own vote" on public.lesson_votes for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "mfa required" on public.lesson_votes;
create policy "mfa required" on public.lesson_votes as restrictive for all to authenticated
  using ((select mfa_ok())) with check ((select mfa_ok()));

create table if not exists public.lesson_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  kind text not null check (kind in ('text', 'code', 'video', 'other')),
  message text not null check (char_length(message) between 5 and 1000),
  status text not null default 'new' check (status in ('new', 'fixed', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists lesson_reports_user_idx on public.lesson_reports (user_id, created_at);
alter table public.lesson_reports enable row level security;
revoke all on public.lesson_reports from anon, authenticated;

create or replace function public.report_lesson(p_lesson uuid, p_kind text, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not mfa_ok() then raise exception 'You must be signed in' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('report' || uid::text));
  if (select count(*) from lesson_reports where user_id = uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'REPORT_LIMIT';
  end if;
  insert into lesson_reports (user_id, lesson_id, kind, message) values (uid, p_lesson, p_kind, btrim(p_message));
end $$;
revoke all on function public.report_lesson(uuid, text, text) from public, anon;
grant execute on function public.report_lesson(uuid, text, text) to authenticated;
