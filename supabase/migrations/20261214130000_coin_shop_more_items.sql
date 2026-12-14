insert into public.shop_items (id, kind, price) values
  ('theme_ocean','editor',500), ('theme_sakura','editor',500), ('theme_midnight','editor',500),
  ('hat_grad','hat',600), ('hat_crown','hat',800), ('glasses_sun','glasses',400), ('glasses_visor','glasses',600),
  ('phones_gamer','phones',800),
  ('banner_galaxy','banner',700), ('banner_waves','banner',700), ('banner_matrix','banner',700),
  ('frame_gold','frame',1000), ('frame_neon','frame',1000), ('frame_fire','frame',1000);
-- a negative spend is a grant (only the database owner can write here)
alter table public.coin_spends drop constraint coin_spends_cost_check;
alter table public.coin_spends add constraint coin_spends_cost_check check (cost <> 0);
