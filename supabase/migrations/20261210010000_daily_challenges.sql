-- Daily challenges: a bank of lab-format tasks, 3 picked per user per day (easy, medium, hard).
-- Rewards: XP (counts for the streak through ach_private.xp_events) and coins.

create table public.challenge_bank (
  id uuid primary key default gen_random_uuid(),
  field text,                                   -- roadmaps.field, null = any field
  stage_id uuid references public.stages(id) on delete set null,  -- topic; null = general
  difficulty smallint not null check (difficulty between 1 and 3),
  title text not null,
  step jsonb not null check (jsonb_typeof(step) = 'object'),      -- same format as a lab step
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index challenge_bank_pick_idx on public.challenge_bank (difficulty) where active;
alter table public.challenge_bank enable row level security;
create policy "mfa required" on public.challenge_bank as restrictive for all to authenticated using ((select public.mfa_ok()));

create table public.challenge_sets (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  slot smallint not null check (slot between 0 and 3),   -- 0 = bonus for finishing all three
  challenge_id uuid references public.challenge_bank(id) on delete set null,
  xp int not null default 0,
  coins int not null default 0,
  assigned_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, day, slot)
);
create index challenge_sets_user_challenge_idx on public.challenge_sets (user_id, challenge_id);
alter table public.challenge_sets enable row level security;
create policy "read own sets" on public.challenge_sets for select to authenticated using (user_id = (select auth.uid()));
create policy "mfa required" on public.challenge_sets as restrictive for all to authenticated using ((select public.mfa_ok()));

-- XP from challenges feeds the existing XP total, level and streak.
create or replace view ach_private.xp_events as
 select up.user_id,
        case l.kind
            when 'lesson'::text then 20
            when 'mini_project'::text then 30
            when 'quiz'::text then 30
            when 'project'::text then 100
            when 'exam'::text then 200
            when 'resource'::text then 5
            else 0
        end as xp,
    l.kind as source,
    up.completed_at as occurred_at,
    (up.completed_at at time zone p.timezone)::date as local_day
   from user_progress up
     join lessons l on l.id = up.lesson_id
     join profiles p on p.id = up.user_id
  where up.status = 'completed'::text
union all
 select c.user_id,
    300 as xp,
    'certificate'::text as source,
    c.issued_at as occurred_at,
    (c.issued_at at time zone p.timezone)::date as local_day
   from certificates c
     join profiles p on p.id = c.user_id
  where c.revoked_at is null
union all
 select cs.user_id,
    cs.xp,
    'challenge'::text as source,
    cs.completed_at as occurred_at,
    (cs.completed_at at time zone p.timezone)::date as local_day
   from challenge_sets cs
     join profiles p on p.id = cs.user_id
  where cs.completed_at is not null;

create or replace function public.get_daily_challenges()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tz text; v_fields text[]; v_day date; d int; v_id uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  select coalesce(nullif(timezone, ''), 'UTC'), coalesce(fields, '{}') into v_tz, v_fields
    from public.profiles where id = v_me;
  v_tz := coalesce(v_tz, 'UTC');
  v_day := (now() at time zone v_tz)::date;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_me::text));

  for d in 1..3 loop
    if not exists (select 1 from public.challenge_sets where user_id = v_me and day = v_day and slot = d) then
      v_id := null;
      -- 1) new for this user, topic already studied
      select b.id into v_id from public.challenge_bank b
       where b.active and b.difficulty = d
         and (b.field is null or b.field = any(v_fields))
         and (b.stage_id is null or exists (
               select 1 from (
                 select count(*) as total, count(*) filter (where up.status = 'completed') as done
                   from public.lessons l
                   left join public.user_progress up on up.lesson_id = l.id and up.user_id = v_me
                  where l.stage_id = b.stage_id) q
                where q.total > 0 and q.done * 2 >= q.total))
         and not exists (select 1 from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id)
       order by random() limit 1;
      -- 2) any new one of this level
      if v_id is null then
        select b.id into v_id from public.challenge_bank b
         where b.active and b.difficulty = d
           and not exists (select 1 from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id)
         order by random() limit 1;
      end if;
      -- 3) bank used up: the one seen longest ago
      if v_id is null then
        select b.id into v_id from public.challenge_bank b
         where b.active and b.difficulty = d
         order by (select max(s.assigned_at) from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id) nulls first, random()
         limit 1;
      end if;
      if v_id is not null then
        insert into public.challenge_sets (user_id, day, slot, challenge_id) values (v_me, v_day, d, v_id)
        on conflict do nothing;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'day', v_day,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slot', s.slot, 'id', b.id, 'difficulty', b.difficulty, 'title', b.title,
               'field', b.field, 'step', b.step, 'done', s.completed_at is not null,
               'xp', (array[10, 20, 30])[b.difficulty], 'coins', (array[5, 10, 15])[b.difficulty]
             ) order by s.slot)
        from public.challenge_sets s join public.challenge_bank b on b.id = s.challenge_id
       where s.user_id = v_me and s.day = v_day and s.slot between 1 and 3), '[]'::jsonb),
    'bonus_done', exists (select 1 from public.challenge_sets where user_id = v_me and day = v_day and slot = 0 and completed_at is not null),
    'bonus_xp', 20, 'bonus_coins', 10,
    'coins_total', coalesce((select sum(coins) from public.challenge_sets where user_id = v_me and completed_at is not null), 0)
  );
end $$;
revoke all on function public.get_daily_challenges() from public, anon;
grant execute on function public.get_daily_challenges() to authenticated;

create or replace function public.complete_challenge(p_slot int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tz text; v_day date; v_diff int; v_xp int; v_coins int; v_done int; v_bonus boolean := false;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  if p_slot is null or p_slot not between 1 and 3 then raise exception 'Bad slot'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_me;
  v_day := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_me::text));

  select b.difficulty into v_diff
    from public.challenge_sets s join public.challenge_bank b on b.id = s.challenge_id
   where s.user_id = v_me and s.day = v_day and s.slot = p_slot and s.completed_at is null;
  if v_diff is null then
    return jsonb_build_object('ok', false, 'reason', 'already_done_or_missing');
  end if;
  v_xp := (array[10, 20, 30])[v_diff];
  v_coins := (array[5, 10, 15])[v_diff];
  update public.challenge_sets set completed_at = now(), xp = v_xp, coins = v_coins
   where user_id = v_me and day = v_day and slot = p_slot;

  select count(*) into v_done from public.challenge_sets
   where user_id = v_me and day = v_day and slot between 1 and 3 and completed_at is not null;
  if v_done = 3 then
    insert into public.challenge_sets (user_id, day, slot, xp, coins, completed_at)
    values (v_me, v_day, 0, 20, 10, now()) on conflict do nothing;
    v_bonus := found;
  end if;
  return jsonb_build_object('ok', true, 'xp', v_xp, 'coins', v_coins, 'all_done', v_done = 3,
                            'bonus', v_bonus, 'bonus_xp', case when v_bonus then 20 else 0 end,
                            'bonus_coins', case when v_bonus then 10 else 0 end);
end $$;
revoke all on function public.complete_challenge(int) from public, anon;
grant execute on function public.complete_challenge(int) to authenticated;
