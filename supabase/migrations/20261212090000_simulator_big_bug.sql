-- A bigger repair job (step.big = true) every 10 days, apart from the normal batch:
-- 7 days, +150 reputation and +40 coins on time.
alter table public.sim_mails add column if not exists big boolean not null default false;

create or replace function public.sim_bank_need()
returns table(field text, unseen integer) language sql stable security definer set search_path = public as $$
  select p.field, min((select count(*) from public.sim_task_bank b
      where b.active and b.field = p.field and b.category <> 'incident' and coalesce(b.step->>'big', '') <> 'true'
        and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)))::int
    from public.simulator_profiles p group by p.field;
$$;

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.sim_deliver()'::regprocedure);
  n := replace(d, 'kind = ''task'' and not urgent', 'kind = ''task'' and not urgent and not big');
  n := replace(n, 'and b.category <> ''incident''', 'and b.category <> ''incident'' and coalesce(b.step->>''big'', '''') <> ''true''');
  n := replace(n, 'if p.incident_at <= now()', $big$-- one bigger repair job every 10 days, outside the normal batch
  if not exists (select 1 from public.sim_mails where user_id = p.user_id and big and created_at > now() - interval '10 days') then
    select * into t from public.sim_task_bank b
     where b.active and b.field = p.field and b.step->>'big' = 'true'
       and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)
     order by random() limit 1;
    if found then
      insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body, task_id, field, due_at, big)
      values (p.user_id, 'task', t.sender_name, public.sim_address(t.sender_name, p.company_name), v_me,
        'BIG BUG: ' || replace(replace(t.subject, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
        replace(replace(t.body, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
        t.id, p.field, now() + interval '7 days', true);
    end if;
  end if;

  if p.incident_at <= now()$big$);
  execute n;

  d := pg_get_functiondef('public.sim_settle()'::regprocedure);
  n := replace(d, 's.id, s.urgent, s.solved_at', 's.id, s.urgent, s.big, s.solved_at');
  n := replace(n, 'when m.urgent then 100', 'when m.big then 150 when m.urgent then 100');
  n := replace(n, 'when m.urgent then 25', 'when m.big then 40 when m.urgent then 25');
  execute n;
end $do$;
