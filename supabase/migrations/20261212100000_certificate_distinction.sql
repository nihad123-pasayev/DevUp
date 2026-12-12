-- "With Distinction": best final exam 90%+ and first-attempt unit-quiz average 90%+
alter table public.certificates add column if not exists distinction boolean not null default false;

create table if not exists public.lesson_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  first_percent int not null check (first_percent between 0 and 100),
  best_percent int not null check (best_percent between 0 and 100),
  created_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
alter table public.lesson_scores enable row level security;
revoke all on public.lesson_scores from anon, authenticated;

create or replace function public.record_score(p_lesson uuid, p_percent int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not mfa_ok() then raise exception 'You must be signed in' using errcode = '28000'; end if;
  if p_percent is null or p_percent < 0 or p_percent > 100
     or not exists (select 1 from lessons where id = p_lesson and kind in ('quiz','exam')) then
    raise exception 'Bad score';
  end if;
  insert into lesson_scores(user_id, lesson_id, first_percent, best_percent)
  values (auth.uid(), p_lesson, p_percent, p_percent)
  on conflict (user_id, lesson_id) do update set best_percent = greatest(lesson_scores.best_percent, excluded.best_percent);
end $$;
revoke all on function public.record_score(uuid, int) from public, anon;
grant execute on function public.record_score(uuid, int) to authenticated;

create or replace function public.cert_distinction(p_user uuid, p_roadmap uuid)
returns boolean language sql stable security definer set search_path = public as $$
  with items as (
    select l.id, l.kind from lessons l join stages s on s.id = l.stage_id
    where s.roadmap_id = p_roadmap and (l.kind = 'exam' or (l.kind = 'quiz' and exists (
      select 1 from lesson_content c where c.lesson_id = l.id
        and case when jsonb_typeof(to_jsonb(c.quiz)) = 'array' then jsonb_array_length(to_jsonb(c.quiz)) > 0 else false end)))
  ),
  sc as (
    select i.kind, x.first_percent, x.best_percent
    from items i left join lesson_scores x on x.lesson_id = i.id and x.user_id = p_user
  )
  select
    exists (select 1 from sc where kind = 'exam')
    and not exists (select 1 from sc where kind = 'exam' and coalesce(best_percent, 0) < 90)
    and not exists (select 1 from sc where kind = 'quiz' and first_percent is null)
    and coalesce((select avg(first_percent) from sc where kind = 'quiz'), 100) >= 90
$$;
revoke all on function public.cert_distinction(uuid, uuid) from public, anon, authenticated;

create or replace function public.cert_set_distinction()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.distinction := cert_distinction(new.user_id, new.roadmap_id);
  return new;
end $$;
revoke all on function public.cert_set_distinction() from public, anon, authenticated;
drop trigger if exists cert_distinction_on_issue on public.certificates;
create trigger cert_distinction_on_issue before insert on public.certificates
  for each row execute function public.cert_set_distinction();

create or replace function public.cert_upgrade_distinction()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update certificates c set distinction = true
  from lessons l join stages s on s.id = l.stage_id
  where l.id = new.lesson_id and c.user_id = new.user_id and c.roadmap_id = s.roadmap_id
    and not c.distinction and cert_distinction(new.user_id, s.roadmap_id);
  return null;
end $$;
revoke all on function public.cert_upgrade_distinction() from public, anon, authenticated;
drop trigger if exists cert_distinction_on_score on public.lesson_scores;
create trigger cert_distinction_on_score after insert or update on public.lesson_scores
  for each row execute function public.cert_upgrade_distinction();

update public.certificates set distinction = public.cert_distinction(user_id, roadmap_id);

drop function public.verify_certificate(text);
create function public.verify_certificate(p_code text)
returns table(code text, recipient_name text, field text, track text, title text, issued_at timestamptz, revoked_at timestamptz, distinction boolean)
language sql stable security definer set search_path = public as $$
  select c.code,
    coalesce(nullif(btrim(c.recipient_name), ''), p.full_name, 'DevUp Learner'),
    r.field, r.track, r.title, c.issued_at, c.revoked_at, c.distinction
  from public.certificates c
  join public.roadmaps r on r.id = c.roadmap_id
  left join public.profiles p on p.id = c.user_id
  where c.code = upper(btrim(p_code))
  limit 1
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated, service_role;
