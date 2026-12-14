alter table public.shop_items drop constraint shop_items_kind_check;
alter table public.shop_items add constraint shop_items_kind_check
  check (kind in ('badge','editor','hat','glasses','phones','banner','frame','hoodie','namecolor'));
insert into public.shop_items (id, kind, price) values
  ('name_ocean','namecolor',600), ('name_sunset','namecolor',600), ('name_gold','namecolor',1200), ('name_rainbow','namecolor',2000),
  ('hoodie_red','hoodie',400), ('hoodie_green','hoodie',400), ('hoodie_purple','hoodie',400), ('hoodie_black','hoodie',600),
  ('banner_city','banner',900), ('banner_lava','banner',700);
-- get_leaderboard also returns name_color now
drop function public.get_leaderboard(text);
create function public.get_leaderboard(p_period text default 'week')
returns table (rank integer, display_name text, xp integer, streak integer, is_you boolean, badge text, name_color text)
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
         case when r.show_on_leaderboard then q.item_id end,
         case when r.show_on_leaderboard then n.item_id end
  from ranked r
  join me on (r.rn <= 3 or r.rn between me.lo and me.lo + 10)
  left join ach_private.user_streaks s on s.user_id = r.id
  left join public.user_equipped q on q.user_id = r.id and q.slot = 'badge'
  left join public.user_equipped n on n.user_id = r.id and n.slot = 'namecolor'
  order by r.rn;
$$;

revoke all on function public.get_leaderboard(text) from public, anon;
grant execute on function public.get_leaderboard(text) to authenticated;
