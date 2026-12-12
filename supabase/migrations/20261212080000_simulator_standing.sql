-- Reputation (0-1000) and coins for the simulator. Every change is one row in sim_events.
alter table public.sim_mails add column if not exists extended boolean not null default false;
alter table public.simulator_profiles
  add column if not exists plan_at timestamptz,
  add column if not exists plan_from bigint,
  add column if not exists demotion int not null default 0;

create table if not exists public.sim_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  mail_id uuid references public.sim_mails(id) on delete cascade,
  kind text not null,
  rep int not null default 0,
  coins int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists sim_events_once on public.sim_events (user_id, mail_id, kind) where mail_id is not null;
create index if not exists sim_events_user on public.sim_events (user_id, id);
alter table public.sim_events enable row level security;
revoke all on public.sim_events from anon, authenticated;

-- one balance for the whole site: challenge coins and simulator coins
create or replace function public.dc_coins(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0,
         coalesce((select sum(coins) from public.challenge_sets where user_id = p_user and completed_at is not null), 0)
       - coalesce((select sum(cost) from public.challenge_skips where user_id = p_user), 0)
       + coalesce((select sum(coins) from public.sim_events where user_id = p_user), 0))::int;
$$;

create or replace function public.sim_reputation(p_user uuid)
returns int language plpgsql stable security definer set search_path = public as $$
declare v int := 500; r record;
begin
  for r in select rep from public.sim_events where user_id = p_user and rep <> 0 order by id loop
    v := least(1000, greatest(0, v + r.rep));
  end loop;
  return v;
end $$;

-- a note from the learner's latest manager
create or replace function public.sim_note(p_user uuid, p_subject text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select from_name, from_email, to_email into m from public.sim_mails
   where user_id = p_user and kind = 'task' order by created_at desc limit 1;
  if m.from_name is null then return; end if;
  insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
  values (p_user, 'note', m.from_name, m.from_email, m.to_email, p_subject, p_body || E'\n\n' || m.from_name);
end $$;

-- Turns what happened to the tasks into events. Safe to call any number of times.
create or replace function public.sim_settle()
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.simulator_profiles; m record; b record;
  v_rep int; v_coins int; v_missed int := 0; v_on_time boolean; v_streak int; v_new bigint;
begin
  select * into p from public.simulator_profiles where user_id = auth.uid() for update;
  if p.user_id is null then return; end if;

  -- deadlines that passed: only the first 3 found at once cost anything
  for m in select s.id from public.sim_mails s
            where s.user_id = p.user_id and s.kind = 'task' and s.solved_at is null and s.skipped_at is null and s.due_at < now()
              and not exists (select 1 from public.sim_events e where e.mail_id = s.id and e.kind = 'missed')
            order by s.due_at loop
    v_missed := v_missed + 1;
    insert into public.sim_events (user_id, mail_id, kind, rep, coins)
    values (p.user_id, m.id, 'missed',
      case when v_missed <= 3 then -60 else 0 end,
      case when v_missed <= 3 then -least(10, public.dc_coins(p.user_id)) else 0 end);
  end loop;
  if v_missed > 0 then
    perform public.sim_note(p.user_id, 'Missed deadline',
      v_missed || case when v_missed = 1 then ' task' else ' tasks' end || ' passed the deadline. Plan your week and tell me early when something is stuck.');
  end if;

  for m in select s.id, s.urgent, s.solved_at, s.due_at, coalesce(t.difficulty, 1) as difficulty
             from public.sim_mails s left join public.sim_task_bank t on t.id = s.task_id
            where s.user_id = p.user_id and s.kind = 'task' and s.solved_at is not null and s.submission is not null
              and not exists (select 1 from public.sim_events e where e.mail_id = s.id and e.kind = 'solved')
            order by s.solved_at loop
    v_on_time := m.solved_at <= m.due_at;
    v_rep := case when not v_on_time then 10 when m.urgent then 100 else (array[30, 50, 80])[m.difficulty] end;
    v_coins := case when not v_on_time then 0 when m.urgent then 25 else (array[10, 15, 20])[m.difficulty] end;
    insert into public.sim_events (user_id, mail_id, kind, rep, coins) values (p.user_id, m.id, 'solved', v_rep, v_coins)
    returning id into v_new;

    -- every 5 tasks in a row delivered on time: praise and a bonus
    select count(*) into v_streak from public.sim_events e
     where e.user_id = p.user_id and e.kind = 'solved' and e.rep >= 30 and e.id <= v_new
       and e.id > coalesce((select max(id) from public.sim_events where user_id = p.user_id and kind = 'missed' and rep < 0), 0);
    if v_on_time and v_streak > 0 and v_streak % 5 = 0 then
      insert into public.sim_events (user_id, mail_id, kind, coins) values (p.user_id, m.id, 'praise', 20) on conflict do nothing;
      perform public.sim_note(p.user_id, 'Great work',
        v_streak || ' tasks in a row delivered on time. The team can rely on you. I have added a bonus of 20 coins.');
    end if;
  end loop;

  insert into public.sim_events (user_id, mail_id, kind, rep, coins)
  select p.user_id, s.id, 'review', 20, 5 from public.sim_mails s
   where s.user_id = p.user_id and s.kind = 'task' and s.score >= 8 and s.submission is not null
     and not exists (select 1 from public.sim_events e where e.mail_id = s.id and e.kind = 'review');

  -- performance plan: under 300 it opens; 5 on-time tasks pass it, a missed deadline fails it
  v_rep := public.sim_reputation(p.user_id);
  if p.plan_at is null then
    if v_rep < 300 then
      update public.simulator_profiles set plan_at = now(),
        plan_from = coalesce((select max(id) from public.sim_events where user_id = p.user_id), 0) where user_id = p.user_id;
      perform public.sim_note(p.user_id, 'Performance plan',
        'Your reputation is below 300, so we are starting a performance plan. Deliver 5 tasks on time. If a deadline is missed during the plan, your level goes down by one.');
    end if;
  else
    select count(*) filter (where kind = 'missed' and rep < 0) as missed, count(*) filter (where kind = 'solved' and rep >= 30) as done
      into b from public.sim_events where user_id = p.user_id and id > p.plan_from;
    if b.missed > 0 then
      update public.simulator_profiles set plan_at = null, plan_from = null, demotion = least(4, demotion + 1) where user_id = p.user_id;
      insert into public.sim_events (user_id, kind, rep) values (p.user_id, 'plan_failed', greatest(0, 350 - v_rep));
      perform public.sim_note(p.user_id, 'Performance plan not passed',
        'A deadline was missed during the plan, so your level goes down by one. We start again from here.');
    elsif b.done >= 5 then
      update public.simulator_profiles set plan_at = null, plan_from = null, demotion = greatest(0, demotion - 1) where user_id = p.user_id;
      insert into public.sim_events (user_id, kind, rep) values (p.user_id, 'plan_passed', greatest(0, 400 - v_rep));
      perform public.sim_note(p.user_id, 'Performance plan passed', 'You delivered 5 tasks on time. The plan is closed. Well done.');
    end if;
  end if;
end $$;

create or replace function public.sim_standing()
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.simulator_profiles;
begin
  select * into p from public.simulator_profiles where user_id = auth.uid();
  if p.user_id is null then return null; end if;
  return jsonb_build_object('reputation', public.sim_reputation(p.user_id), 'coins', public.dc_coins(p.user_id),
    'demotion', p.demotion,
    'plan', case when p.plan_at is null then null else
      (select count(*) from public.sim_events where user_id = p.user_id and id > p.plan_from and kind = 'solved' and rep >= 30) end);
end $$;

-- 50 coins: 24 more hours for one task, once, before its deadline
create or replace function public.sim_extend(p_mail uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.simulator_profiles where user_id = auth.uid() for update;
  if public.dc_coins(auth.uid()) < 50 then raise exception 'You need 50 coins.'; end if;
  update public.sim_mails set due_at = due_at + interval '24 hours', extended = true
   where id = p_mail and user_id = auth.uid() and kind = 'task' and not urgent and not extended
     and solved_at is null and skipped_at is null and due_at > now();
  if not found then raise exception 'This deadline cannot be extended.'; end if;
  insert into public.sim_events (user_id, mail_id, kind, coins) values (auth.uid(), p_mail, 'extend', -50);
end $$;

do $do$
declare d text;
begin
  -- the mailbox poll keeps the score up to date
  d := pg_get_functiondef('public.sim_mailbox()'::regprocedure);
  if position('sim_settle' in d) = 0 then
    execute replace(d, 'perform public.sim_deliver();', 'perform public.sim_deliver(); perform public.sim_settle();');
  end if;
  -- a lost level shows in the career page and on the certificate
  d := pg_get_functiondef('public.sim_career()'::regprocedure);
  if position('demotion' in d) = 0 then
    execute replace(d, '''rank'', public.sim_rank(r.solved, v_rate),',
      '''rank'', (array[''Intern'', ''Junior'', ''Middle'', ''Senior'', ''Lead''])[greatest(1, array_position(array[''Intern'', ''Junior'', ''Middle'', ''Senior'', ''Lead''], public.sim_rank(r.solved, v_rate)) - coalesce((select demotion from public.simulator_profiles where user_id = auth.uid()), 0))],');
  end if;
  -- work rejected by the server check loses its points
  d := pg_get_functiondef('public.sim_reject(uuid,text)'::regprocedure);
  if position('sim_events' in d) = 0 then
    execute replace(d, 'if m.id is null then return; end if;',
      'if m.id is null then return; end if; delete from public.sim_events where mail_id = m.id and kind in (''solved'', ''praise'', ''review'');');
  end if;
end $do$;

revoke all on function public.sim_reputation(uuid), public.sim_note(uuid, text, text), public.sim_settle(), public.sim_standing(),
  public.sim_extend(uuid) from public, anon, authenticated;
grant execute on function public.sim_standing(), public.sim_extend(uuid) to authenticated;
