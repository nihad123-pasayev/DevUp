-- Daily challenges extras: skip (1 free per day, then coins), history + practice, topic stats, evening reminder.

create table if not exists public.challenge_skips (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  slot smallint not null,
  challenge_id uuid references public.challenge_bank(id) on delete set null,
  cost int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists challenge_skips_user_day on public.challenge_skips (user_id, day);
alter table public.challenge_skips enable row level security;
revoke all on public.challenge_skips from anon, authenticated;

-- Coins balance = earned - spent on skips
create or replace function public.dc_coins(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select sum(coins) from public.challenge_sets where user_id = p_user and completed_at is not null), 0)::int
       - coalesce((select sum(cost) from public.challenge_skips where user_id = p_user), 0)::int;
$$;
revoke all on function public.dc_coins(uuid) from public, anon, authenticated;

-- Picks a challenge for a user: own field first (topic studied), then own field any topic, then (optionally) repeats.
create or replace function public.dc_pick(p_user uuid, p_diff int, p_fields text[], p_skip uuid[] default '{}', p_repeat boolean default true)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  select b.id into v_id from public.challenge_bank b
   where b.active and b.difficulty = p_diff
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields))
     and (b.stage_id is null or exists (
           select 1 from (
             select count(*) as total, count(*) filter (where up.status = 'completed') as done
               from public.lessons l
               left join public.user_progress up on up.lesson_id = l.id and up.user_id = p_user
              where l.stage_id = b.stage_id) q
            where q.total > 0 and q.done * 2 >= q.total))
     and not exists (select 1 from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id)
     and not exists (select 1 from public.challenge_skips k where k.user_id = p_user and k.challenge_id = b.id)
   order by random() limit 1;
  if v_id is not null then return v_id; end if;

  select b.id into v_id from public.challenge_bank b
   where b.active and b.difficulty = p_diff
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields) or cardinality(p_fields) = 0)
     and not exists (select 1 from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id)
     and not exists (select 1 from public.challenge_skips k where k.user_id = p_user and k.challenge_id = b.id)
   order by random() limit 1;
  if v_id is not null or not p_repeat then return v_id; end if;

  select b.id into v_id from public.challenge_bank b
   where b.active and b.difficulty = p_diff
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields) or cardinality(p_fields) = 0)
   order by (select max(s.assigned_at) from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id) nulls first, random()
   limit 1;
  return v_id;
end $$;
revoke all on function public.dc_pick(uuid, int, text[], uuid[], boolean) from public, anon, authenticated;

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
    -- an unfinished slot whose task was deleted from the bank is assigned again
    delete from public.challenge_sets
     where user_id = v_me and day = v_day and slot = d and challenge_id is null and completed_at is null;
    if not exists (select 1 from public.challenge_sets where user_id = v_me and day = v_day and slot = d) then
      v_id := public.dc_pick(v_me, d, v_fields, '{}', true);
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
    'coins_total', public.dc_coins(v_me),
    'skips_today', (select count(*) from public.challenge_skips where user_id = v_me and day = v_day),
    'skip_cost', 10
  );
end $$;
revoke all on function public.get_daily_challenges() from public, anon;
grant execute on function public.get_daily_challenges() to authenticated;

-- Swap one unfinished task for another of the same level. First skip of the day is free, then 10 coins.
create or replace function public.skip_challenge(p_slot int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tz text; v_fields text[]; v_day date; v_cur uuid; v_diff int; v_new uuid; v_used int; v_cost int;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  if p_slot is null or p_slot not between 1 and 3 then raise exception 'Bad slot'; end if;
  select coalesce(nullif(timezone, ''), 'UTC'), coalesce(fields, '{}') into v_tz, v_fields
    from public.profiles where id = v_me;
  v_day := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_me::text));

  select s.challenge_id, b.difficulty into v_cur, v_diff
    from public.challenge_sets s join public.challenge_bank b on b.id = s.challenge_id
   where s.user_id = v_me and s.day = v_day and s.slot = p_slot and s.completed_at is null;
  if v_cur is null then
    return jsonb_build_object('ok', false, 'reason', 'missing_or_done');
  end if;

  select count(*) into v_used from public.challenge_skips where user_id = v_me and day = v_day;
  v_cost := case when v_used = 0 then 0 else 10 end;
  if v_cost > 0 and public.dc_coins(v_me) < v_cost then
    return jsonb_build_object('ok', false, 'reason', 'no_coins', 'cost', v_cost);
  end if;

  v_new := public.dc_pick(v_me, v_diff, v_fields, array[v_cur], false);
  if v_new is null then
    return jsonb_build_object('ok', false, 'reason', 'no_other');
  end if;

  insert into public.challenge_skips (user_id, day, slot, challenge_id, cost) values (v_me, v_day, p_slot, v_cur, v_cost);
  update public.challenge_sets set challenge_id = v_new, assigned_at = now()
   where user_id = v_me and day = v_day and slot = p_slot;
  return jsonb_build_object('ok', true, 'cost', v_cost);
end $$;
revoke all on function public.skip_challenge(int) from public, anon;
grant execute on function public.skip_challenge(int) to authenticated;

-- Past tasks (light list, no task body)
create or replace function public.get_my_challenge_history(p_limit int default 90)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_me uuid := auth.uid(); v_tz text; v_day date;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_me;
  v_day := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  return coalesce((
    select jsonb_agg(r order by r.day desc, r.slot) from (
      select s.day, s.slot, b.id, b.title, b.field, b.difficulty, st.title as topic,
             s.completed_at is not null as done
        from public.challenge_sets s
        join public.challenge_bank b on b.id = s.challenge_id
        left join public.stages st on st.id = b.stage_id
       where s.user_id = v_me and s.slot between 1 and 3
         and (s.day < v_day or s.completed_at is not null)
       order by s.day desc, s.slot
       limit greatest(1, least(coalesce(p_limit, 90), 300))
    ) r), '[]'::jsonb);
end $$;
revoke all on function public.get_my_challenge_history(int) from public, anon;
grant execute on function public.get_my_challenge_history(int) to authenticated;

-- The task body of a task the user has already been given (for practice, no reward)
create or replace function public.get_challenge_practice(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_me uuid := auth.uid(); v_r jsonb;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  select jsonb_build_object('id', b.id, 'title', b.title, 'difficulty', b.difficulty, 'field', b.field, 'step', b.step)
    into v_r
    from public.challenge_bank b
   where b.id = p_id and exists (select 1 from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id);
  return v_r;
end $$;
revoke all on function public.get_challenge_practice(uuid) from public, anon;
grant execute on function public.get_challenge_practice(uuid) to authenticated;

-- Stats per field and topic
create or replace function public.get_my_challenge_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  return jsonb_build_object(
    'assigned', (select count(*) from public.challenge_sets where user_id = v_me and slot between 1 and 3),
    'done', (select count(*) from public.challenge_sets where user_id = v_me and slot between 1 and 3 and completed_at is not null),
    'skips', (select count(*) from public.challenge_skips where user_id = v_me),
    'by_level', coalesce((
      select jsonb_agg(jsonb_build_object('difficulty', x.difficulty, 'assigned', x.assigned, 'done', x.done) order by x.difficulty)
        from (select b.difficulty, count(*) assigned, count(*) filter (where s.completed_at is not null) done
                from public.challenge_sets s join public.challenge_bank b on b.id = s.challenge_id
               where s.user_id = v_me and s.slot between 1 and 3 group by b.difficulty) x), '[]'::jsonb),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('field', x.field, 'topic', x.topic, 'assigned', x.assigned, 'done', x.done)
                       order by x.assigned desc, x.topic)
        from (select b.field, coalesce(st.title, 'General') topic, count(*) assigned,
                     count(*) filter (where s.completed_at is not null) done
                from public.challenge_sets s
                join public.challenge_bank b on b.id = s.challenge_id
                left join public.stages st on st.id = b.stage_id
               where s.user_id = v_me and s.slot between 1 and 3
               group by b.field, coalesce(st.title, 'General')) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.get_my_challenge_stats() from public, anon;
grant execute on function public.get_my_challenge_stats() to authenticated;

-- Evening reminder (19:00 local time): active learners with no daily challenge done today.
-- Respects Settings -> Notifications -> "Daily learning reminder".
create or replace function public.send_challenge_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare r record; v_lt timestamp; n int := 0;
begin
  for r in
    select p.id, coalesce(nullif(p.timezone, ''), 'UTC') tz
      from public.profiles p
     where coalesce(p.notification_prefs ->> 'reminder', 'true') <> 'false'
  loop
    begin
      v_lt := now() at time zone r.tz;
      continue when extract(hour from v_lt) <> 19;
      continue when not exists (select 1 from ach_private.xp_events e
                                 where e.user_id = r.id and e.occurred_at > now() - interval '14 days');
      continue when exists (select 1 from public.challenge_sets s
                             where s.user_id = r.id and s.day = v_lt::date and s.slot between 1 and 3 and s.completed_at is not null);
      continue when exists (select 1 from public.notifications x
                             where x.user_id = r.id and x.type = 'reminder'
                               and x.data ->> 'kind' = 'daily_challenge' and x.data ->> 'day' = v_lt::date::text);
      insert into public.notifications (user_id, type, title, body, data)
      values (r.id, 'reminder', 'Daily challenge is waiting',
              'You have not solved a daily challenge today. Do one to keep your streak going.',
              jsonb_build_object('kind', 'daily_challenge', 'day', v_lt::date));
      n := n + 1;
    exception when others then
      continue; -- a bad timezone value must not stop the others
    end;
  end loop;
  return n;
end $$;
revoke all on function public.send_challenge_reminders() from public, anon, authenticated;

select cron.unschedule('devup-challenge-reminders') where exists (select 1 from cron.job where jobname = 'devup-challenge-reminders');
select cron.schedule('devup-challenge-reminders', '5 * * * *', $$select public.send_challenge_reminders()$$);
