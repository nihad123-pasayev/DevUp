-- Simulator deadlines do not run on rest days: the due time moves past them.
create function ach_private.user_tz(p_uid uuid) returns text
language sql stable set search_path = public as $$
  select coalesce((select nullif(timezone, '') from public.profiles where id = p_uid), 'UTC');
$$;

-- the moment p_span of working time after p_from
create function ach_private.add_work(p_uid uuid, p_from timestamptz, p_span interval) returns timestamptz
language plpgsql stable set search_path = public as $$
declare v_tz text := ach_private.user_tz(p_uid); v_at timestamptz := p_from; v_left interval := p_span;
  v_day date; v_end timestamptz;
begin
  for i in 1 .. 400 loop
    v_day := (v_at at time zone v_tz)::date;
    v_end := ((v_day + 1)::timestamp) at time zone v_tz;
    if not ach_private.is_rest_day(p_uid, v_day) then
      if v_left <= v_end - v_at then return v_at + v_left; end if;
      v_left := v_left - (v_end - v_at);
    end if;
    v_at := v_end;
  end loop;
  return v_at + v_left;
end;
$$;

-- working time between two moments
create function ach_private.work_between(p_uid uuid, p_from timestamptz, p_to timestamptz) returns interval
language plpgsql stable set search_path = public as $$
declare v_tz text := ach_private.user_tz(p_uid); v_at timestamptz := p_from; v_sum interval := '0';
  v_day date; v_end timestamptz;
begin
  while v_at < p_to loop
    v_day := (v_at at time zone v_tz)::date;
    v_end := ((v_day + 1)::timestamp) at time zone v_tz;
    if not ach_private.is_rest_day(p_uid, v_day) then v_sum := v_sum + (least(v_end, p_to) - v_at); end if;
    v_at := v_end;
  end loop;
  return v_sum;
end;
$$;

-- tasks that are already open
update public.sim_mails set due_at = ach_private.add_work(user_id, now(), due_at - now())
 where kind = 'task' and solved_at is null and skipped_at is null and due_at > now();

create function ach_private.sim_due_skips_rest() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'task' and new.due_at is not null then
    if tg_op = 'INSERT' and new.due_at > now() then
      new.due_at := ach_private.add_work(new.user_id, now(), new.due_at - now());
    elsif tg_op = 'UPDATE' and new.due_at > old.due_at
          and coalesce(current_setting('devup.rest_moved', true), '') <> 'on' then
      new.due_at := ach_private.add_work(new.user_id, old.due_at, new.due_at - old.due_at); -- extension
    end if;
  end if;
  return new;
end;
$$;
create trigger sim_due_skips_rest before insert or update of due_at on public.sim_mails
  for each row execute function ach_private.sim_due_skips_rest();

-- When the rest days change, open tasks keep the same working time.
create or replace function public.set_rest_days(p_days smallint[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_days smallint[]; v_ids uuid[]; v_left interval[];
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_days from unnest(p_days) x where x is not null;
  if cardinality(v_days) > 3 then raise exception 'You can choose up to 3 rest days'; end if;

  select array_agg(id), array_agg(ach_private.work_between(v_uid, now(), due_at))
    into v_ids, v_left from public.sim_mails
   where user_id = v_uid and kind = 'task' and solved_at is null and skipped_at is null and due_at > now();

  insert into public.rest_days (user_id, effective_from, days)
  values (v_uid, (now() at time zone ach_private.user_tz(v_uid))::date + 1, v_days)
  on conflict (user_id, effective_from) do update set days = excluded.days;

  perform set_config('devup.rest_moved', 'on', true);
  for i in 1 .. coalesce(cardinality(v_ids), 0) loop
    update public.sim_mails set due_at = ach_private.add_work(v_uid, now(), v_left[i]) where id = v_ids[i];
  end loop;
  perform set_config('devup.rest_moved', '', true);
end;
$$;

-- no urgent 30-minute incidents on a rest day
do $mig$
declare src text; new text;
begin
  src := pg_get_functiondef('public.sim_deliver'::regproc);
  new := regexp_replace(src, 'if p.incident_at <= now\(\) and',
    'if p.incident_at <= now() and not ach_private.is_rest_day(p.user_id, v_today) and');
  if new = src then raise exception 'sim_deliver: pattern not found'; end if;
  execute new;
end
$mig$;
