-- Challenge bank monitor: tells the owner when a field/level is about to run out of new tasks.
-- 1 task per level per day, so "tasks left" for a user == "days left" at that level.

-- Admins (add yourself once: insert into public.app_admins (user_id) values ('<your user id>');)
create table public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
create policy "mfa required" on public.app_admins as restrictive for all to authenticated using ((select public.mfa_ok()));
-- no permissive policy: nobody reads the table directly, only is_admin() does

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Open alerts. A row exists only while the problem exists (it disappears when fixed).
create table public.challenge_bank_alerts (
  field text not null,
  difficulty smallint not null check (difficulty between 1 and 3),
  status text not null check (status in ('missing', 'empty', 'low')),
  min_left int,            -- days left for the user who is closest to running out
  users int not null default 0,
  first_seen timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (field, difficulty)
);
alter table public.challenge_bank_alerts enable row level security;
create policy "mfa required" on public.challenge_bank_alerts as restrictive for all to authenticated using ((select public.mfa_ok()));
create policy "admin read" on public.challenge_bank_alerts for select to authenticated using ((select public.is_admin()));

-- Per field and level: own tasks, users who chose the field, days left for the worst-off user, status.
-- status: missing = no task written for this field+level, empty = someone has seen all of them,
--         low = someone has p_low days or fewer left, ok.
create or replace function public.challenge_bank_stats(p_low int default 14)
returns table (field text, difficulty smallint, own int, users int, min_left int, status text)
language sql stable security definer set search_path = public as $$
  with u as (
    select p.id, p.fields from public.profiles p where cardinality(coalesce(p.fields, '{}')) > 0
  ), lv as (select generate_series(1, 3)::smallint as d),
  per_user as (
    select u.id, lv.d, u.fields,
      (select count(*) from public.challenge_bank b
        where b.active and b.difficulty = lv.d and (b.field is null or b.field = any(u.fields))) as pool,
      (select count(distinct s.challenge_id) from public.challenge_sets s
         join public.challenge_bank b on b.id = s.challenge_id
        where s.user_id = u.id and b.active and b.difficulty = lv.d
          and (b.field is null or b.field = any(u.fields))) as seen
    from u cross join lv
  ), per_field as (
    select f as field, pu.d as difficulty, min(pu.pool - pu.seen)::int as min_left, count(*)::int as users
      from per_user pu cross join lateral unnest(pu.fields) f
     group by 1, 2
  ), grid as (
    select r.field, lv.d as difficulty from (select distinct rm.field from public.roadmaps rm) r cross join lv
  )
  select g.field, g.difficulty,
         (select count(*) from public.challenge_bank b where b.active and b.field = g.field and b.difficulty = g.difficulty)::int as own,
         coalesce(pf.users, 0) as users,
         pf.min_left,
         case
           when not exists (select 1 from public.challenge_bank b where b.active and b.field = g.field and b.difficulty = g.difficulty) then 'missing'
           when pf.min_left is null then 'ok'
           when pf.min_left <= 0 then 'empty'
           when pf.min_left <= p_low then 'low'
           else 'ok'
         end as status
    from grid g left join per_field pf on pf.field = g.field and pf.difficulty = g.difficulty
   order by g.field, g.difficulty;
$$;
revoke all on function public.challenge_bank_stats(int) from public, anon, authenticated;

-- For the future admin page.
create or replace function public.admin_challenge_bank_health(p_low int default 14)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (select public.is_admin()) then raise exception 'Not allowed'; end if;
  return coalesce((select jsonb_agg(to_jsonb(s)) from public.challenge_bank_stats(p_low) s), '[]'::jsonb);
end $$;
revoke all on function public.admin_challenge_bank_health(int) from public, anon;
grant execute on function public.admin_challenge_bank_health(int) to authenticated;

-- Daily check (pg_cron). Keeps challenge_bank_alerts in sync and sends the admins ONE notification
-- when something new or worse appears (not every day for the same problem).
create or replace function public.refresh_challenge_alerts(p_low int default 14)
returns int language plpgsql security definer set search_path = public as $$
declare v_changed int; v_body text;
begin
  create temp table _cur on commit drop as
    select s.field, s.difficulty, s.status, s.min_left, s.users
      from public.challenge_bank_stats(p_low) s
     where s.status <> 'ok' and s.users > 0;      -- only fields somebody actually chose
  create temp table _chg on commit drop as
    select c.* from _cur c
      left join public.challenge_bank_alerts a on a.field = c.field and a.difficulty = c.difficulty
     where a.field is null or a.status <> c.status;

  insert into public.challenge_bank_alerts (field, difficulty, status, min_left, users)
    select field, difficulty, status, min_left, users from _cur
  on conflict (field, difficulty) do update
    set status = excluded.status, min_left = excluded.min_left, users = excluded.users, updated_at = now();
  delete from public.challenge_bank_alerts a
   where not exists (select 1 from _cur c where c.field = a.field and c.difficulty = a.difficulty);

  select count(*) into v_changed from _chg;
  if v_changed > 0 then
    select string_agg(
             c.field || ' · ' || (array['easy', 'medium', 'hard'])[c.difficulty] || ': ' ||
             case c.status when 'missing' then 'no tasks yet'
                           when 'empty' then 'ran out'
                           else c.min_left || ' day(s) left' end,
             E'\n' order by c.field, c.difficulty)
      into v_body from _chg c;
    insert into public.notifications (user_id, type, title, body, data)
      select a.user_id, 'update', 'Daily challenges: the task bank needs new tasks', v_body,
             jsonb_build_object('kind', 'challenge_bank_alert', 'count', v_changed)
        from public.app_admins a;
  end if;
  return v_changed;
end $$;
revoke all on function public.refresh_challenge_alerts(int) from public, anon, authenticated;

select cron.schedule('devup-challenge-bank-check', '15 4 * * *', $$select public.refresh_challenge_alerts()$$);
