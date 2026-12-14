-- Coin shop: cosmetics, streak restore and question boost. Everything goes through functions.
create table public.shop_items (
  id text primary key,
  kind text not null check (kind in ('badge','editor','hat','glasses','phones','banner','frame')),
  price int not null check (price > 0),
  min_streak int not null default 0
);
insert into public.shop_items (id, kind, price, min_streak) values
  ('badge_30','badge',200,30), ('badge_90','badge',500,90), ('badge_180','badge',1500,180),
  ('theme_neon','editor',250,0), ('theme_matrix','editor',250,0), ('theme_retro','editor',250,0),
  ('hat_cap','hat',200,0), ('glasses_dark','glasses',200,0), ('phones_studio','phones',300,0),
  ('banner_aurora','banner',300,0), ('banner_circuit','banner',300,0), ('banner_sunset','banner',300,0),
  ('frame_pulse','frame',400,0), ('frame_rainbow','frame',400,0);

create table public.user_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.shop_items(id),
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create table public.user_equipped (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null,
  item_id text not null references public.shop_items(id),
  primary key (user_id, slot)
);
create table public.coin_spends (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  cost int not null check (cost > 0),
  created_at timestamptz not null default now()
);
create index coin_spends_user on public.coin_spends (user_id);
create table public.streak_restores (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table public.post_boosts (
  post_id uuid primary key references public.posts(id) on delete cascade,
  until timestamptz not null
);
alter table public.shop_items enable row level security;
alter table public.user_items enable row level security;
alter table public.user_equipped enable row level security;
alter table public.coin_spends enable row level security;
alter table public.streak_restores enable row level security;
alter table public.post_boosts enable row level security;
revoke all on public.shop_items, public.user_items, public.user_equipped, public.coin_spends,
  public.streak_restores, public.post_boosts from anon, authenticated;

create or replace function public.dc_coins(p_user uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select greatest(0,
         coalesce((select sum(coins) from public.challenge_sets where user_id = p_user and completed_at is not null), 0)
       - coalesce((select sum(cost) from public.challenge_skips where user_id = p_user), 0)
       + coalesce((select sum(coins) from public.sim_events where user_id = p_user), 0)
       - coalesce((select sum(cost) from public.coin_spends where user_id = p_user), 0))::int;
$$;

-- a restored day counts like a free day
create or replace function ach_private.streak_calc(p_uid uuid, p_days date[], p_today date, out longest integer, out current integer, out last_rest date)
returns record language plpgsql stable set search_path to 'public' as $$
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
        if exists (select 1 from public.streak_restores s where s.user_id = p_uid and s.day = x) then
          x := x + 1;
          continue;
        end if;
        if not ach_private.is_rest_day(p_uid, x) then ok := false; exit; end if;
        if wk is distinct from date_trunc('week', x)::date then wk := date_trunc('week', x)::date; used := 0; end if;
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

-- the missed days of a break that happened in the last 3 days (at most 3 days long)
create or replace function ach_private.restore_offer(p_uid uuid)
returns date[] language plpgsql stable set search_path to 'public' as $$
declare v_tz text; v_today date; x date; v_first date; v_missing date[] := '{}'; v_active boolean;
begin
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = p_uid;
  v_today := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  select min(local_day) into v_first from ach_private.xp_events where user_id = p_uid and xp > 0;
  if v_first is null then return '{}'; end if;
  x := v_today - 1;
  while x >= v_first loop
    v_active := exists (select 1 from ach_private.xp_events where user_id = p_uid and xp > 0 and local_day = x)
             or exists (select 1 from public.streak_restores where user_id = p_uid and day = x);
    if v_active then
      if cardinality(v_missing) > 0 then return v_missing; end if;
    elsif cardinality(v_missing) = 0 and x < v_today - 3 then
      return '{}';  -- the break is too old to repair
    elsif not ach_private.is_rest_day(p_uid, x) then
      v_missing := array_prepend(x, v_missing);
      if cardinality(v_missing) > 3 then return '{}'; end if;
    end if;
    x := x - 1;
  end loop;
  return v_missing;
end;
$$;

create or replace function public.shop_state()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_days date[]; v_used int; v_cost int := 0; v_tz text; i int;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select coalesce(nullif(timezone, ''), 'UTC') into v_tz from public.profiles where id = v_uid;
  v_days := ach_private.restore_offer(v_uid);
  select count(*) into v_used from public.streak_restores
   where user_id = v_uid and created_at >= (date_trunc('week', now() at time zone coalesce(v_tz, 'UTC')) at time zone coalesce(v_tz, 'UTC'));
  for i in 1 .. cardinality(v_days) loop
    v_cost := v_cost + coalesce((array[100, 200, 400])[v_used + i], 0);
  end loop;
  return jsonb_build_object(
    'coins', public.dc_coins(v_uid),
    'current_streak', coalesce((select current_streak from ach_private.user_streaks where user_id = v_uid), 0),
    'longest_streak', coalesce((select longest_streak from ach_private.user_streaks where user_id = v_uid), 0),
    'restore', jsonb_build_object('days', cardinality(v_days), 'cost', v_cost, 'left', greatest(0, 3 - v_used),
                                  'next_cost', coalesce((array[100, 200, 400])[v_used + 1], 0)),
    'items', (select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'price', s.price, 'min_streak', s.min_streak,
                'owned', u.item_id is not null, 'equipped', e.item_id is not null) order by s.min_streak, s.price, s.id)
                from public.shop_items s
                left join public.user_items u on u.user_id = v_uid and u.item_id = s.id
                left join public.user_equipped e on e.user_id = v_uid and e.item_id = s.id));
end $$;

create or replace function public.shop_buy(p_item text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); it public.shop_items;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_uid::text));
  select * into it from public.shop_items where id = p_item;
  if it.id is null then raise exception 'NO_ITEM'; end if;
  if exists (select 1 from public.user_items where user_id = v_uid and item_id = it.id) then raise exception 'OWNED'; end if;
  if it.min_streak > coalesce((select longest_streak from ach_private.user_streaks where user_id = v_uid), 0) then
    raise exception 'STREAK_TOO_SHORT';
  end if;
  if public.dc_coins(v_uid) < it.price then raise exception 'NO_COINS'; end if;
  insert into public.user_items (user_id, item_id) values (v_uid, it.id);
  insert into public.coin_spends (user_id, reason, cost) values (v_uid, 'item:' || it.id, it.price);
  insert into public.user_equipped (user_id, slot, item_id) values (v_uid, it.kind, it.id)
  on conflict (user_id, slot) do update set item_id = excluded.item_id;
end $$;

-- p_item null takes the slot off
create or replace function public.shop_equip(p_slot text, p_item text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  if p_item is null then
    delete from public.user_equipped where user_id = v_uid and slot = p_slot;
    return;
  end if;
  if not exists (select 1 from public.user_items u join public.shop_items s on s.id = u.item_id
                  where u.user_id = v_uid and u.item_id = p_item and s.kind = p_slot) then
    raise exception 'NOT_OWNED';
  end if;
  insert into public.user_equipped (user_id, slot, item_id) values (v_uid, p_slot, p_item)
  on conflict (user_id, slot) do update set item_id = excluded.item_id;
end $$;

create or replace function public.restore_streak()
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_state jsonb; v_days date[]; v_cost int;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_uid::text));
  v_days := ach_private.restore_offer(v_uid);
  if cardinality(v_days) = 0 then raise exception 'NOTHING_TO_RESTORE'; end if;
  v_state := public.shop_state();
  if cardinality(v_days) > (v_state -> 'restore' ->> 'left')::int then raise exception 'WEEK_LIMIT'; end if;
  v_cost := (v_state -> 'restore' ->> 'cost')::int;
  if public.dc_coins(v_uid) < v_cost then raise exception 'NO_COINS'; end if;
  insert into public.streak_restores (user_id, day) select v_uid, unnest(v_days);
  insert into public.coin_spends (user_id, reason, cost) values (v_uid, 'streak_restore', v_cost);
  return v_cost;
end $$;

create or replace function public.boost_post(p_post uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_uid::text));
  if not exists (select 1 from public.posts where id = p_post and user_id = v_uid and kind = 'question') then
    raise exception 'NOT_YOURS';
  end if;
  if exists (select 1 from public.post_boosts where post_id = p_post and until > now()) then raise exception 'ALREADY'; end if;
  if public.dc_coins(v_uid) < 150 then raise exception 'NO_COINS'; end if;
  insert into public.post_boosts (post_id, until) values (p_post, now() + interval '24 hours')
  on conflict (post_id) do update set until = excluded.until;
  insert into public.coin_spends (user_id, reason, cost) values (v_uid, 'boost', 150);
end $$;

create or replace function public.active_boosts()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select post_id from public.post_boosts where until > now() and auth.uid() is not null;
$$;

create or replace function public.cosmetics_for(p_ids uuid[])
returns table (user_id uuid, slot text, item_id text) language sql stable security definer set search_path to 'public' as $$
  select e.user_id, e.slot, e.item_id from public.user_equipped e
   where auth.uid() is not null and public.mfa_ok() and e.user_id = any (p_ids[1:200]);
$$;

revoke all on function ach_private.restore_offer(uuid) from public, anon, authenticated;

-- same leaderboard with the badge
drop function public.get_leaderboard(text);
create function public.get_leaderboard(p_period text default 'week')
returns table (rank integer, display_name text, xp integer, streak integer, is_you boolean, badge text)
language sql stable security definer set search_path to 'public', 'ach_private' as $$
  with b as (
    select case p_period
      when 'week' then date_trunc('week', now(), 'UTC')
      when 'month' then date_trunc('month', now(), 'UTC')
      else timestamptz 'epoch' end as since
  ), totals as (
    select p.id, p.full_name, p.created_at, p.show_on_leaderboard,
           coalesce(sum(e.xp) filter (where e.occurred_at >= b.since), 0)::int as xp
    from public.profiles p
    cross join b
    left join ach_private.xp_events e on e.user_id = p.id
    group by p.id, p.full_name, p.created_at, p.show_on_leaderboard
  ), ranked as (
    select t.*, row_number() over (order by t.xp desc, t.created_at asc, t.id) as rn from totals t
  ), me as (
    select greatest(rn - 5, 1) as lo from ranked where id = auth.uid()
  )
  select r.rn::int,
         case when not r.show_on_leaderboard then 'Anonymous learner'
              when position(' ' in btrim(coalesce(r.full_name, ''))) > 0
              then split_part(btrim(r.full_name), ' ', 1) || ' ' || upper(left(split_part(btrim(r.full_name), ' ', 2), 1)) || '.'
              else coalesce(nullif(btrim(r.full_name), ''), 'Learner') end,
         r.xp,
         coalesce(s.current_streak, 0),
         r.id = auth.uid(),
         case when r.show_on_leaderboard then q.item_id end
  from ranked r
  join me on (r.rn <= 3 or r.rn between me.lo and me.lo + 10)
  left join ach_private.user_streaks s on s.user_id = r.id
  left join public.user_equipped q on q.user_id = r.id and q.slot = 'badge'
  order by r.rn;
$$;

revoke all on function public.shop_state(), public.shop_buy(text), public.shop_equip(text, text),
  public.restore_streak(), public.boost_post(uuid), public.active_boosts(), public.cosmetics_for(uuid[]),
  public.get_leaderboard(text) from public, anon;
grant execute on function public.shop_state(), public.shop_buy(text), public.shop_equip(text, text),
  public.restore_streak(), public.boost_post(uuid), public.active_boosts(), public.cosmetics_for(uuid[]),
  public.get_leaderboard(text) to authenticated;
