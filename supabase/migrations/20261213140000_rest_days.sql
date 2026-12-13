-- Rest days: up to 3 weekdays a week on which a missed day does not break the streak.
-- A rest day does not add to the streak. Default: Sunday.
create table public.rest_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  effective_from date not null,
  days smallint[] not null check (cardinality(days) <= 3 and days <@ array[0,1,2,3,4,5,6]::smallint[]),
  primary key (user_id, effective_from)
);
alter table public.rest_days enable row level security;
create policy "read own rest days" on public.rest_days for select to authenticated using (user_id = auth.uid());
create policy "mfa required" on public.rest_days as restrictive for all to authenticated
  using (public.mfa_ok()) with check (public.mfa_ok());

-- days: 0 = Sunday ... 6 = Saturday. The setting that was in force on that date counts.
create function ach_private.is_rest_day(p_uid uuid, p_day date) returns boolean
language sql stable set search_path = public as $$
  select coalesce(
    (select r.days from public.rest_days r
      where r.user_id = p_uid and r.effective_from <= p_day
      order by r.effective_from desc limit 1),
    array[0]::smallint[]
  ) @> array[extract(dow from p_day)::smallint];
$$;

-- p_days: the days with activity, sorted and distinct.
create function ach_private.streak_calc(
  p_uid uuid, p_days date[], p_today date,
  out longest int, out current int, out last_rest date
) language plpgsql stable set search_path = public as $$
declare
  d date; prev date; x date; wk date;
  used int := 0; len int := 0; ok boolean; rest date; idx int := 0;
  n int := coalesce(cardinality(p_days), 0);
begin
  longest := 0; current := 0;
  -- one extra step with today, to see whether the last run is still alive
  while idx <= n loop
    idx := idx + 1;
    d := case when idx <= n then p_days[idx] else p_today end;
    ok := prev is not null;
    if ok then
      x := prev + 1;
      while x < d loop
        if not ach_private.is_rest_day(p_uid, x) then ok := false; exit; end if;
        if wk is distinct from date_trunc('week', x)::date then
          wk := date_trunc('week', x)::date; used := 0;
        end if;
        used := used + 1;
        if used > 3 then ok := false; exit; end if;
        rest := x;
        x := x + 1;
      end loop;
    end if;
    if idx > n then
      if ok then current := len; last_rest := rest; end if;
    else
      if ok then len := len + 1; else len := 1; rest := null; end if;
      longest := greatest(longest, len);
      prev := d;
    end if;
  end loop;
end;
$$;

create or replace view ach_private.user_streaks as
  select a.user_id, c.current as current_streak, c.longest as longest_streak
    from (select user_id, array_agg(distinct local_day order by local_day) as days
            from ach_private.xp_events where xp > 0 group by user_id) a
    join public.profiles p on p.id = a.user_id
   cross join lateral ach_private.streak_calc(a.user_id, a.days, (now() at time zone p.timezone)::date) c;

-- A change applies from tomorrow, so a day that was already missed cannot be repaired.
create function public.set_rest_days(p_days smallint[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tz text; v_days smallint[];
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_days from unnest(p_days) x where x is not null;
  if cardinality(v_days) > 3 then raise exception 'You can choose up to 3 rest days'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_uid;
  insert into public.rest_days (user_id, effective_from, days)
  values (v_uid, (now() at time zone coalesce(v_tz, 'UTC'))::date + 1, v_days)
  on conflict (user_id, effective_from) do update set days = excluded.days;
end;
$$;

-- The Dashboard streak (days with a finished lesson) and the rest-day settings.
create function public.get_my_streak() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tz text; v_today date; v_days date[]; c record;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_uid;
  v_today := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  select array_agg(distinct (completed_at at time zone coalesce(v_tz, 'UTC'))::date
                   order by (completed_at at time zone coalesce(v_tz, 'UTC'))::date)
    into v_days from public.user_progress where user_id = v_uid and completed_at is not null;
  select * into c from ach_private.streak_calc(v_uid, v_days, v_today);
  return jsonb_build_object(
    'current', c.current,
    'rest_used', c.current > 0 and coalesce(c.last_rest >= v_today - 6, false),
    'rest_today', ach_private.is_rest_day(v_uid, v_today) and not coalesce(v_today = any (v_days), false),
    'days', coalesce((select to_jsonb(r.days) from public.rest_days r where r.user_id = v_uid
                       order by r.effective_from desc limit 1), '[0]'::jsonb));
end;
$$;

revoke execute on function public.set_rest_days(smallint[]), public.get_my_streak() from public, anon;
grant execute on function public.set_rest_days(smallint[]), public.get_my_streak() to authenticated;

-- Year in review and the evening reminders follow the same rule.
do $mig$
declare src text; new text;
begin
  src := pg_get_functiondef('public.get_my_wrapped'::regproc);
  new := regexp_replace(src,
    'select coalesce\(max\(c\), 0\) into v_streak from \(.*?\) y group by g\s*\) z;',
    'select coalesce((ach_private.streak_calc(v_uid, array_agg(distinct local_day order by local_day), current_date)).longest, 0)
    into v_streak from ach_private.xp_events
    where user_id = v_uid and occurred_at >= v_from and occurred_at < v_to;');
  if new = src then raise exception 'wrapped: pattern not found'; end if;
  execute new;

  src := pg_get_functiondef('public.send_streak_reminders'::regproc);
  new := regexp_replace(src,
    'where exists \(select 1 from ach_private.xp_events e\s+where e.user_id = d.uid and e.local_day = \(now\(\) at time zone d.tz\)::date - 1\)',
    'where exists (select 1 from ach_private.user_streaks s where s.user_id = d.uid and s.current_streak > 0)
       and not ach_private.is_rest_day(d.uid, (now() at time zone d.tz)::date)');
  if new = src then raise exception 'reminders: pattern not found'; end if;
  execute new;

  src := pg_get_functiondef('public.send_challenge_reminders'::regproc);
  new := regexp_replace(src, '(continue when extract\(hour from v_lt\) <> 19;)',
    '\1
      continue when ach_private.is_rest_day(r.id, v_lt::date);');
  if new = src then raise exception 'challenge reminders: pattern not found'; end if;
  execute new;
end
$mig$;
