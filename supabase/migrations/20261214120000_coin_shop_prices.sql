-- Higher shop prices
update public.shop_items set price = case
  when id = 'badge_30' then 500 when id = 'badge_90' then 1500 when id = 'badge_180' then 4000
  when kind = 'editor' then 500 when kind in ('hat', 'glasses') then 400 when kind = 'phones' then 600
  when kind = 'banner' then 700 when kind = 'frame' then 1000 else price end;

do $$
begin
  execute replace(pg_get_functiondef('public.shop_state()'::regprocedure), 'array[100, 200, 400]', 'array[150, 300, 600]');
  execute replace(replace(pg_get_functiondef('public.boost_post(uuid)'::regprocedure),
    '< 150 then', '< 250 then'), '''boost'', 150)', '''boost'', 250)');
end $$;
