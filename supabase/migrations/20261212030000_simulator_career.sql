-- Simulator: urgent incidents, career ranks and certificate, manager chat, code review and daily report.
alter table public.simulator_profiles
  add column if not exists incident_day date,
  add column if not exists incident_at timestamptz,
  add column if not exists cert_code text unique;
alter table public.sim_mails
  add column if not exists urgent boolean not null default false,
  add column if not exists review text,
  add column if not exists score smallint check (score between 1 and 10);

create table if not exists public.sim_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mail_id uuid not null references public.sim_mails(id) on delete cascade,
  mine boolean not null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists sim_chats_user_idx on public.sim_chats (user_id, mail_id, created_at);
create table if not exists public.sim_reports (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  body text not null,
  rating smallint not null check (rating between 1 and 5),
  feedback text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.sim_chats enable row level security;
alter table public.sim_reports enable row level security;
revoke all on public.sim_chats, public.sim_reports from anon, authenticated;

create or replace function public.sim_tz()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select p.timezone from public.profiles p
    where p.id = auth.uid() and p.timezone in (select name from pg_timezone_names)), 'Asia/Baku');
$$;

create or replace function public.sim_deliver()
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.simulator_profiles; t public.sim_task_bank;
  v_name text; v_me text; v_tz text := public.sim_tz(); v_today date; v_count int; v_done int;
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
      || p.field || E'.\n\nEvery day your managers send you 3 to 5 tasks, each with its own deadline, and sometimes an urgent incident. Work on a branch in the Code Editor, commit, push and open a pull request. When every check passes, the task is reported as solved automatically.\n\nGood luck,\nHR Team');
  end if;

  v_today := (now() at time zone v_tz)::date;
  if p.task_day is distinct from v_today then
    p.task_target := 3 + floor(random() * 3)::int;
    p.incident_at := case when random() < 0.5 then now() + (10 + random() * 50) * interval '1 minute' end;
    update public.simulator_profiles set task_day = v_today, task_target = p.task_target,
      incident_day = v_today, incident_at = p.incident_at where user_id = p.user_id;
  end if;

  loop
    select count(*) filter (where not urgent and (created_at at time zone v_tz)::date = v_today), count(*) filter (where solved_at is not null)
      into v_count, v_done from public.sim_mails where user_id = p.user_id and kind = 'task';
    exit when v_count >= p.task_target;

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
      t.id, p.field, now() + t.difficulty * interval '24 hours');
  end loop;

  -- urgent incident: at an unannounced time, 30 minutes to fix it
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

create or replace function public.sim_rank(p_solved int, p_rate int)
returns text language sql immutable set search_path = public as $$
  select case
    when p_solved >= 100 and p_rate >= 80 then 'Lead'
    when p_solved >= 50 and p_rate >= 70 then 'Senior'
    when p_solved >= 20 and p_rate >= 60 then 'Middle'
    when p_solved >= 5 then 'Junior'
    else 'Intern' end;
$$;

create or replace function public.sim_career()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_tz text := public.sim_tz(); v_today date; v_day date; v_streak int := 0; r record; v_rate int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  v_today := (now() at time zone v_tz)::date;
  select count(*)::int as total,
         count(*) filter (where solved_at is not null)::int as solved,
         count(*) filter (where solved_at <= due_at)::int as on_time,
         count(*) filter (where solved_at is null and due_at < now())::int as overdue,
         count(*) filter (where urgent and solved_at is not null)::int as incidents,
         round(avg(score), 1) as review
    into r from public.sim_mails where user_id = auth.uid() and kind = 'task';
  v_rate := case when r.solved = 0 then 0 else round(100.0 * r.on_time / r.solved) end;

  v_day := v_today;
  if not exists (select 1 from public.sim_mails where user_id = auth.uid() and kind = 'task' and (solved_at at time zone v_tz)::date = v_day) then
    v_day := v_day - 1;
  end if;
  while exists (select 1 from public.sim_mails where user_id = auth.uid() and kind = 'task' and (solved_at at time zone v_tz)::date = v_day) loop
    v_streak := v_streak + 1;
    v_day := v_day - 1;
  end loop;

  return jsonb_build_object('total', r.total, 'solved', r.solved, 'on_time', r.on_time, 'overdue', r.overdue,
    'incidents', r.incidents, 'review', r.review, 'rate', v_rate, 'streak', v_streak, 'rank', public.sim_rank(r.solved, v_rate),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'solved',
        (select count(*) from public.sim_mails m where m.user_id = auth.uid() and m.kind = 'task' and (m.solved_at at time zone v_tz)::date = d::date)) order by d)
      from generate_series(v_today - 13, v_today, interval '1 day') d));
end $$;

create or replace function public.sim_certificate()
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.simulator_profiles; c jsonb := public.sim_career();
begin
  if (c->>'solved')::int < 20 then raise exception 'Solve 20 tasks to get the certificate.'; end if;
  update public.simulator_profiles set cert_code = coalesce(cert_code, 'DU-SIM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
   where user_id = auth.uid() returning * into p;
  return jsonb_build_object('name', public.sim_my_name(), 'field', p.field, 'code', p.cert_code,
    'solved', c->'solved', 'rate', c->'rate', 'rank', c->'rank', 'date', (now() at time zone public.sim_tz())::date);
end $$;

create or replace function public.sim_complete(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.sim_mails; v_before text; v_after text;
begin
  v_before := public.sim_career()->>'rank';
  update public.sim_mails set solved_at = now() where id = p_id and user_id = auth.uid() and kind = 'task' and solved_at is null
  returning * into m;
  if m.id is null then return; end if;
  insert into public.sim_mails (user_id, folder, kind, from_name, from_email, to_email, subject, body, is_read)
  values (m.user_id, 'sent', 'solved', public.sim_my_name(), m.to_email, m.from_email, 'Solved: ' || m.subject,
    E'Hi,\n\nMy pull request is merged and all checks passed.\n\n' || public.sim_my_name(), true);
  insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
  values (m.user_id, 'solved', m.from_name, m.from_email, m.to_email, 'Re: ' || m.subject,
    E'Great work! The task is solved and all checks passed' || case when now() <= m.due_at then ', on time.' else '.' end
    || E'\n\n' || m.from_name);
  v_after := public.sim_career()->>'rank';
  if v_after <> v_before then
    insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
    select p.user_id, 'note', 'HR Team', public.sim_address('hr', p.company_name), m.to_email, 'Promotion: you are now ' || v_after,
      E'Congratulations!\n\nBased on your results, your new position is ' || v_after || ' in ' || p.field || E'. See the Career app for details.\n\nHR Team'
      from public.simulator_profiles p where p.user_id = m.user_id;
  end if;
end $$;

create or replace function public.sim_chat_list(p_mail uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'mine', mine, 'body', body, 'at', created_at) order by created_at), '[]'::jsonb)
    from public.sim_chats where user_id = auth.uid() and mail_id = p_mail;
$$;

create or replace function public.sim_report_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_tz text := public.sim_tz(); v_today date;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  v_today := (now() at time zone v_tz)::date;
  return jsonb_build_object('today', v_today,
    'assigned', (select count(*) from public.sim_mails where user_id = auth.uid() and kind = 'task' and (created_at at time zone v_tz)::date = v_today),
    'solved', (select coalesce(jsonb_agg(subject), '[]'::jsonb) from public.sim_mails where user_id = auth.uid() and kind = 'task' and (solved_at at time zone v_tz)::date = v_today),
    'reports', (select coalesce(jsonb_agg(to_jsonb(x) order by x.day desc), '[]'::jsonb)
                  from (select day, body, rating, feedback from public.sim_reports where user_id = auth.uid() order by day desc limit 14) x));
end $$;

revoke all on function public.sim_tz(), public.sim_deliver(), public.sim_rank(int, int), public.sim_career(), public.sim_certificate(),
  public.sim_complete(uuid), public.sim_chat_list(uuid), public.sim_report_list() from public, anon, authenticated;
grant execute on function public.sim_career(), public.sim_certificate(), public.sim_complete(uuid),
  public.sim_chat_list(uuid), public.sim_report_list() to authenticated;
