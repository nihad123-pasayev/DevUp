-- 3 free streak restores each calendar month (user's timezone); after that the coin price and weekly limit apply.
alter table public.streak_restores add column if not exists free boolean not null default false;

create or replace function public.shop_state()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_days date[]; v_used int; v_free int; v_cost int := 0; v_tz text; v_now timestamp; i int;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');
  v_now := now() at time zone v_tz;
  v_days := ach_private.restore_offer(v_uid);
  select count(*) into v_used from public.streak_restores
   where user_id = v_uid and not free and created_at >= (date_trunc('week', v_now) at time zone v_tz);
  select greatest(0, 3 - count(*))::int into v_free from public.streak_restores
   where user_id = v_uid and free and created_at >= (date_trunc('month', v_now) at time zone v_tz);
  for i in v_free + 1 .. cardinality(v_days) loop
    v_cost := v_cost + coalesce((array[150, 300, 600])[v_used + i - v_free], 0);
  end loop;
  return jsonb_build_object(
    'coins', public.dc_coins(v_uid),
    'current_streak', coalesce((select current_streak from ach_private.user_streaks where user_id = v_uid), 0),
    'longest_streak', coalesce((select longest_streak from ach_private.user_streaks where user_id = v_uid), 0),
    'restore', jsonb_build_object('days', cardinality(v_days), 'cost', v_cost,
                                  'free_left', v_free, 'left', v_free + greatest(0, 3 - v_used),
                                  'next_cost', case when v_free > 0 then 0 else coalesce((array[150, 300, 600])[v_used + 1], 0) end),
    'items', (select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'price', s.price, 'min_streak', s.min_streak,
                'owned', u.item_id is not null, 'equipped', e.item_id is not null) order by s.min_streak, s.price, s.id)
                from public.shop_items s
                left join public.user_items u on u.user_id = v_uid and u.item_id = s.id
                left join public.user_equipped e on e.user_id = v_uid and e.item_id = s.id));
end $$;

create or replace function public.restore_streak()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_state jsonb; v_days date[]; v_cost int; v_free int;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_uid::text));
  v_days := ach_private.restore_offer(v_uid);
  if cardinality(v_days) = 0 then raise exception 'NOTHING_TO_RESTORE'; end if;
  v_state := public.shop_state();
  if cardinality(v_days) > (v_state -> 'restore' ->> 'left')::int then raise exception 'WEEK_LIMIT'; end if;
  v_cost := (v_state -> 'restore' ->> 'cost')::int;
  v_free := (v_state -> 'restore' ->> 'free_left')::int;
  if public.dc_coins(v_uid) < v_cost then raise exception 'NO_COINS'; end if;
  insert into public.streak_restores (user_id, day, free)
  select v_uid, d, n <= v_free from unnest(v_days) with ordinality as t(d, n);
  if v_cost > 0 then
    insert into public.coin_spends (user_id, reason, cost) values (v_uid, 'streak_restore', v_cost);
  end if;
  return v_cost;
end $$;
