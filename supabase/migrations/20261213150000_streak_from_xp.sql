-- The Dashboard shows the same streak as the profile and the leaderboard: any day that earned XP.
create or replace function public.get_my_streak() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tz text; v_today date; v_days date[]; c record;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_uid;
  v_today := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  select array_agg(distinct local_day order by local_day)
    into v_days from ach_private.xp_events where user_id = v_uid and xp > 0;
  select * into c from ach_private.streak_calc(v_uid, v_days, v_today);
  return jsonb_build_object(
    'current', c.current,
    'rest_used', c.current > 0 and coalesce(c.last_rest >= v_today - 6, false),
    'rest_today', ach_private.is_rest_day(v_uid, v_today) and not coalesce(v_today = any (v_days), false),
    'days', coalesce((select to_jsonb(r.days) from public.rest_days r where r.user_id = v_uid
                       order by r.effective_from desc limit 1), '[0]'::jsonb));
end;
$$;
