-- Simulator: 3-5 new tasks every day, per-task deadlines, appearance settings, change code.
alter table public.simulator_profiles
  add column if not exists prefs jsonb not null default '{}'::jsonb,
  add column if not exists task_day date,
  add column if not exists task_target int not null default 0;

create or replace function public.sim_deliver()
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.simulator_profiles; t public.sim_task_bank;
  v_name text; v_me text; v_tz text; v_today date; v_count int; v_done int;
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
      || p.field || E'.\n\nEvery day your managers send you 3 to 5 tasks, each with its own deadline. Open a task in the Code Editor and submit it. When every check passes, the task is reported as solved automatically.\n\nGood luck,\nHR Team');
  end if;

  select timezone into v_tz from public.profiles where id = p.user_id;
  if v_tz is null or not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Baku'; end if;
  v_today := (now() at time zone v_tz)::date;
  if p.task_day is distinct from v_today then
    p.task_target := 3 + floor(random() * 3)::int;
    update public.simulator_profiles set task_day = v_today, task_target = p.task_target where user_id = p.user_id;
  end if;

  -- if the bank had too few tasks, the rest of today's batch arrives on a later visit
  loop
    select count(*) filter (where (created_at at time zone v_tz)::date = v_today), count(*) filter (where solved_at is not null)
      into v_count, v_done from public.sim_mails where user_id = p.user_id and kind = 'task';
    exit when v_count >= p.task_target;

    select * into t from public.sim_task_bank b
     where b.active and b.field = p.field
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
end $$;

create or replace function public.sim_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.simulator_profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into v from public.simulator_profiles where user_id = auth.uid();
  return jsonb_build_object(
    'exists', v.user_id is not null,
    'company', v.company_name,
    'field', v.field,
    'prefs', coalesce(v.prefs, '{}'::jsonb),
    'required', 10,
    'units', (select coalesce(jsonb_object_agg(f.field, f.units), '{}'::jsonb) from public.sim_field_units() f));
end $$;

create or replace function public.sim_set_prefs(p_prefs jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_prefs) <> 'object' or char_length(p_prefs::text) > 1000 then raise exception 'Invalid settings'; end if;
  update public.simulator_profiles set prefs = p_prefs where user_id = auth.uid();
end $$;

create or replace function public.sim_change_pin(p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.sim_unlock(p_old);
  if (r->>'ok')::boolean then perform public.sim_reset_pin(p_new); end if;
  return r;
end $$;

-- For the task generator (service role): unseen tasks left for the neediest learner of each field.
create or replace function public.sim_bank_need()
returns table (field text, unseen int) language sql stable security definer set search_path = public as $$
  select p.field, min((select count(*) from public.sim_task_bank b
      where b.active and b.field = p.field
        and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)))::int
    from public.simulator_profiles p group by p.field;
$$;

revoke all on function public.sim_set_prefs(jsonb), public.sim_change_pin(text, text), public.sim_bank_need() from public, anon, authenticated;
grant execute on function public.sim_set_prefs(jsonb), public.sim_change_pin(text, text) to authenticated;
grant execute on function public.sim_bank_need() to service_role;
