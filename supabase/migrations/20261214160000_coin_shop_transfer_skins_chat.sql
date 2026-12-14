alter table public.shop_items drop constraint shop_items_kind_check;
alter table public.shop_items add constraint shop_items_kind_check
  check (kind in ('badge','editor','hat','glasses','phones','banner','frame','hoodie','namecolor','skin','bubble','chatbg'));
insert into public.shop_items (id, kind, price) values
  ('skin_astronaut','skin',1500), ('skin_ninja','skin',1500), ('skin_wizard','skin',1800),
  ('bubble_purple','bubble',500), ('bubble_green','bubble',500), ('bubble_sunset','bubble',700), ('bubble_gold','bubble',1000),
  ('chat_dots','chatbg',400), ('chat_night','chatbg',600), ('chat_waves','chatbg',600);

create or replace function public.send_coins(p_to uuid, p_amount int)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_today int; v_name text;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  if p_amount is null or p_amount < 10 or p_amount > 500 then raise exception 'BAD_AMOUNT'; end if;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_uid::text));
  if not ach_private.can_gift(v_uid, p_to) then raise exception 'CANNOT_GIFT'; end if;
  select coalesce(sum(cost), 0) into v_today from public.coin_spends
   where user_id = v_uid and reason like 'sent:%' and created_at > now() - interval '24 hours';
  if v_today + p_amount > 500 then raise exception 'DAILY_LIMIT'; end if;
  if public.dc_coins(v_uid) < p_amount then raise exception 'NO_COINS'; end if;
  insert into public.coin_spends (user_id, reason, cost) values
    (v_uid, 'sent:' || p_to, p_amount), (p_to, 'received:' || v_uid, -p_amount);
  select coalesce(nullif(btrim(full_name), ''), username, 'Someone') into v_name from public.profiles where id = v_uid;
  insert into public.notifications (user_id, type, title, body, data)
  values (p_to, 'social', 'You got coins', v_name || ' sent you ' || p_amount || ' coins.', jsonb_build_object('link', '/shop'));
  return public.dc_coins(v_uid);
end $$;
revoke all on function public.send_coins(uuid, int) from public, anon;
grant execute on function public.send_coins(uuid, int) to authenticated;
