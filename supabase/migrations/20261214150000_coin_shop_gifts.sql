create or replace function ach_private.can_gift(p_from uuid, p_to uuid)
returns boolean language sql stable set search_path to 'public' as $$
  select p_from <> p_to
     and exists (select 1 from public.profiles where id = p_to and show_on_leaderboard)
     and not exists (select 1 from public.user_blocks b
                      where (b.blocker_id = p_from and b.blocked_id = p_to) or (b.blocker_id = p_to and b.blocked_id = p_from));
$$;
revoke all on function ach_private.can_gift(uuid, uuid) from public, anon, authenticated;

create or replace function public.gift_options(p_to uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  if not ach_private.can_gift(v_uid, p_to) then raise exception 'CANNOT_GIFT'; end if;
  return jsonb_build_object(
    'coins', public.dc_coins(v_uid),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'price', s.price) order by s.price, s.id)
                         from public.shop_items s
                        where s.kind <> 'badge'
                          and not exists (select 1 from public.user_items u where u.user_id = p_to and u.item_id = s.id)), '[]'::jsonb));
end $$;

create or replace function public.gift_item(p_to uuid, p_item text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); it public.shop_items; v_name text;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_uid::text));
  if not ach_private.can_gift(v_uid, p_to) then raise exception 'CANNOT_GIFT'; end if;
  select * into it from public.shop_items where id = p_item and kind <> 'badge';
  if it.id is null then raise exception 'NO_ITEM'; end if;
  if public.dc_coins(v_uid) < it.price then raise exception 'NO_COINS'; end if;
  insert into public.user_items (user_id, item_id) values (p_to, it.id) on conflict do nothing;
  if not found then raise exception 'THEY_OWN'; end if;
  insert into public.coin_spends (user_id, reason, cost) values (v_uid, 'gift:' || it.id || ':' || p_to, it.price);
  select coalesce(nullif(btrim(full_name), ''), username, 'Someone') into v_name from public.profiles where id = v_uid;
  insert into public.notifications (user_id, type, title, body, data)
  values (p_to, 'social', 'You got a gift', v_name || ' sent you a gift. Open the Shop to use it.', jsonb_build_object('link', '/shop'));
end $$;

revoke all on function public.gift_options(uuid), public.gift_item(uuid, text) from public, anon;
grant execute on function public.gift_options(uuid), public.gift_item(uuid, text) to authenticated;
