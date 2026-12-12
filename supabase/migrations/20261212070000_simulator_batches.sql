-- A new batch of 3-5 tasks arrives only when none is waiting: every earlier task is
-- solved, reported as broken, or past its deadline. Urgent incidents stay separate.
create or replace function public.sim_deliver()
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.simulator_profiles; t public.sim_task_bank;
  v_name text; v_me text; v_tz text := public.sim_tz(); v_today date; v_done int;
begin
  select * into p from public.simulator_profiles where user_id = auth.uid() for update;
  if p.user_id is null then raise exception 'no simulator'; end if;
  v_name := public.sim_my_name();
  v_me := public.sim_address(v_name, p.company_name);

  if not exists (select 1 from public.sim_mails where user_id = p.user_id and kind = 'welcome') then
    insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
    values (p.user_id, 'welcome', 'HR Team', public.sim_address('hr', p.company_name), v_me,
      'Welcome to ' || p.company_name,
      'Hi ' || split_part(v_name, ' ', 1) || E',\n\nWelcome to ' || p.company_name || '! Your computer is ready and you are joining the team to work in '
      || p.field || E'.\n\nYour managers send you 3 to 5 tasks at a time, each with its own deadline. The next ones arrive when these are finished or their deadline has passed. Sometimes there is an urgent incident too. Work on a branch in the Code Editor, commit, push and open a pull request. When every check passes, the task is reported as solved automatically.\n\nGood luck,\nHR Team');
  end if;

  v_today := (now() at time zone v_tz)::date;
  if p.incident_day is distinct from v_today then
    p.incident_at := case when random() < 0.5 then now() + (10 + random() * 50) * interval '1 minute' end;
    update public.simulator_profiles set incident_day = v_today, incident_at = p.incident_at where user_id = p.user_id;
  end if;

  if not exists (select 1 from public.sim_mails where user_id = p.user_id and kind = 'task' and not urgent
                  and solved_at is null and skipped_at is null and due_at > now()) then
    select count(*) into v_done from public.sim_mails where user_id = p.user_id and kind = 'task' and solved_at is not null;
    for i in 1 .. 3 + floor(random() * 3)::int loop
      select * into t from public.sim_task_bank b
       where b.active and b.field = p.field and b.category <> 'incident'
         and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)
       order by abs(b.difficulty - least(3, 1 + v_done / 5)) + random() * 1.5
       limit 1;
      exit when not found;

      insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body, task_id, field, due_at)
      values (p.user_id, 'task', t.sender_name, public.sim_address(t.sender_name, p.company_name), v_me,
        replace(replace(t.subject, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
        replace(replace(t.body, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
        t.id, p.field, now() + (t.difficulty + 1) * interval '24 hours');
    end loop;
  end if;

  if p.incident_at <= now() and coalesce(p.prefs->>'incidents', 'true') <> 'false' then
    select * into t from public.sim_task_bank b
     where b.active and b.field = p.field and b.category = 'incident'
       and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)
     order by b.difficulty, random() limit 1;
    if found then
      insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body, task_id, field, due_at, urgent)
      values (p.user_id, 'task', t.sender_name, public.sim_address(t.sender_name, p.company_name), v_me,
        'URGENT: ' || replace(replace(t.subject, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
        E'This is urgent. You have 30 minutes.\n\n' || replace(replace(t.body, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
        t.id, p.field, now() + interval '30 minutes', true);
      update public.simulator_profiles set incident_at = null where user_id = p.user_id;
    end if;
  end if;
end $$;

-- Tasks can only be closed through the server check (sim-verify -> sim_accept)
revoke all on function public.sim_complete(uuid) from public, anon, authenticated;
