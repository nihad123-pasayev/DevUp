-- Simulator: saved work, server-side verification, broken-task reports.
alter table public.sim_mails
  add column if not exists submission jsonb,
  add column if not exists verified_at timestamptz,
  add column if not exists skipped_at timestamptz;
alter table public.sim_task_bank add column if not exists reports int not null default 0;

create table if not exists public.sim_work (
  user_id uuid not null references auth.users(id) on delete cascade,
  mail_id uuid not null references public.sim_mails(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) <= 300000),
  updated_at timestamptz not null default now(),
  primary key (user_id, mail_id)
);
create table if not exists public.sim_task_reports (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.sim_task_bank(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, task_id)
);
alter table public.sim_work enable row level security;
alter table public.sim_task_reports enable row level security;
revoke all on public.sim_work, public.sim_task_reports from anon, authenticated;

create or replace function public.sim_work_save(p_mail uuid, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.sim_mails where id = p_mail and user_id = auth.uid() and kind = 'task') then
    raise exception 'Task not found';
  end if;
  insert into public.sim_work (user_id, mail_id, data) values (auth.uid(), p_mail, p_data)
  on conflict (user_id, mail_id) do update set data = excluded.data, updated_at = now();
end $$;

-- "There is a problem with this task": it leaves the list and (at most 3 a day) another one is sent.
create or replace function public.sim_skip(p_mail uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare m public.sim_mails; v_tz text := public.sim_tz(); v_today int;
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'Describe the problem in a few words.'; end if;
  select count(*) into v_today from public.sim_mails
   where user_id = auth.uid() and (skipped_at at time zone v_tz)::date = (now() at time zone v_tz)::date;
  if v_today >= 3 then raise exception 'You can report 3 tasks a day.'; end if;
  update public.sim_mails set skipped_at = now() where id = p_mail and user_id = auth.uid() and kind = 'task' and solved_at is null and skipped_at is null
  returning * into m;
  if m.id is null then raise exception 'Task not found'; end if;
  insert into public.sim_task_reports (user_id, task_id, reason) values (m.user_id, m.task_id, left(btrim(p_reason), 500))
  on conflict do nothing;
  -- two different learners reporting the same task switches it off
  update public.sim_task_bank set reports = (select count(*) from public.sim_task_reports r where r.task_id = m.task_id) where id = m.task_id;
  update public.sim_task_bank set active = false where id = m.task_id and reports >= 2;
  insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
  values (m.user_id, 'note', m.from_name, m.from_email, m.to_email, 'Re: ' || m.subject,
    E'Thanks for reporting it. I have closed this task, it will not count against you.\n\n' || m.from_name);
end $$;

-- Called only by the sim-verify function (service role) after it has checked the code.
create or replace function public.sim_accept(p_user uuid, p_mail uuid, p_files jsonb, p_verified boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  update public.sim_mails set submission = p_files, verified_at = case when p_verified then now() end
   where id = p_mail and user_id = p_user and kind = 'task' and solved_at is null and skipped_at is null;
  if found then perform public.sim_complete(p_mail); end if;
end $$;

-- The nightly verifier found that a waiting solution does not pass on the server.
create or replace function public.sim_reject(p_mail uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare m public.sim_mails;
begin
  update public.sim_mails set solved_at = null, submission = null
   where id = p_mail and kind = 'task' and solved_at is not null and verified_at is null
  returning * into m;
  if m.id is null then return; end if;
  insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
  values (m.user_id, 'note', 'CI Server', 'ci@' || split_part(m.from_email, '@', 2), m.to_email, 'Build failed: ' || m.subject,
    E'The server checks did not pass, so the task is open again.\n\n' || left(p_reason, 500));
end $$;

-- only work that went through the verifier counts
create or replace function public.sim_career()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_tz text := public.sim_tz(); v_today date; v_day date; v_streak int := 0; r record; v_rate int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  v_today := (now() at time zone v_tz)::date;
  select count(*)::int as total,
         count(*) filter (where submission is not null)::int as solved,
         count(*) filter (where verified_at is not null)::int as verified,
         count(*) filter (where submission is not null and solved_at <= due_at)::int as on_time,
         count(*) filter (where solved_at is null and due_at < now())::int as overdue,
         count(*) filter (where urgent and submission is not null)::int as incidents,
         round(avg(score), 1) as review
    into r from public.sim_mails where user_id = auth.uid() and kind = 'task' and skipped_at is null;
  v_rate := case when r.solved = 0 then 0 else round(100.0 * r.on_time / r.solved) end;

  v_day := v_today;
  if not exists (select 1 from public.sim_mails where user_id = auth.uid() and submission is not null and (solved_at at time zone v_tz)::date = v_day) then
    v_day := v_day - 1;
  end if;
  while exists (select 1 from public.sim_mails where user_id = auth.uid() and submission is not null and (solved_at at time zone v_tz)::date = v_day) loop
    v_streak := v_streak + 1;
    v_day := v_day - 1;
  end loop;

  return jsonb_build_object('total', r.total, 'solved', r.solved, 'verified', r.verified, 'on_time', r.on_time, 'overdue', r.overdue,
    'incidents', r.incidents, 'review', r.review, 'rate', v_rate, 'streak', v_streak, 'rank', public.sim_rank(r.solved, v_rate),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'solved',
        (select count(*) from public.sim_mails m where m.user_id = auth.uid() and m.submission is not null and (m.solved_at at time zone v_tz)::date = d::date)) order by d)
      from generate_series(v_today - 13, v_today, interval '1 day') d));
end $$;

create or replace function public.sim_certificate()
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.simulator_profiles; c jsonb := public.sim_career();
begin
  if (c->>'verified')::int < 20 then raise exception 'You need 20 server-verified tasks for the certificate.'; end if;
  update public.simulator_profiles set cert_code = coalesce(cert_code, 'DU-SIM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
   where user_id = auth.uid() returning * into p;
  return jsonb_build_object('name', public.sim_my_name(), 'field', p.field, 'code', p.cert_code,
    'solved', c->'verified', 'rate', c->'rate', 'rank', c->'rank', 'date', (now() at time zone public.sim_tz())::date);
end $$;

create or replace function public.sim_mailbox()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.sim_deliver();
  return coalesce((
    select jsonb_agg(to_jsonb(m) - 'user_id' - 'came_from' - 'submission' || jsonb_build_object(
             'work', w.data,
             'task', case when b.id is null or m.kind <> 'task' or m.skipped_at is not null then null else jsonb_build_object(
               'title', b.title, 'category', b.category, 'difficulty', b.difficulty, 'role', b.sender_role,
               'step', b.step - 'solution') end)
           order by m.created_at desc)
      from public.sim_mails m
      left join public.sim_task_bank b on b.id = m.task_id
      left join public.sim_work w on w.mail_id = m.id and w.user_id = m.user_id
     where m.user_id = auth.uid()), '[]'::jsonb);
end $$;

-- reported tasks do not use up today's quota
do $do$
begin
  execute replace(pg_get_functiondef('public.sim_deliver()'::regprocedure),
    'where not urgent and (created_at', 'where not urgent and skipped_at is null and (created_at');
end $do$;

revoke all on function public.sim_work_save(uuid, jsonb), public.sim_skip(uuid, text), public.sim_accept(uuid, uuid, jsonb, boolean),
  public.sim_reject(uuid, text) from public, anon, authenticated;
grant execute on function public.sim_work_save(uuid, jsonb), public.sim_skip(uuid, text) to authenticated;
grant execute on function public.sim_accept(uuid, uuid, jsonb, boolean), public.sim_reject(uuid, text) to service_role;
