-- Simulator: open after 3 finished units (was 10) and let the finished units of the chosen
-- field decide what the learner gets: task difficulty, urgent incidents, big bug jobs, top ranks.
--   units 3-4  Intern  : easy tasks first (harder ones only if no easy task is left, so nobody runs dry)
--   units 5-7  Junior  : up to medium tasks + urgent incidents
--   units 8-9  Middle  : hard tasks + big bug jobs
--   units 10+  Senior and Lead ranks open (still earned by solved tasks)

create or replace function public.sim_my_units() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select f.units from public.sim_field_units() f
                    join public.simulator_profiles p on p.field = f.field and p.user_id = auth.uid()), 0)::int;
$$;

-- The rank earned by solved tasks, held back by the units finished in the field.
create or replace function public.sim_rank_capped(p_solved int, p_rate int) returns text
language sql stable security definer set search_path = public as $$
  select (array['Intern', 'Junior', 'Middle', 'Senior', 'Lead'])[least(
    array_position(array['Intern', 'Junior', 'Middle', 'Senior', 'Lead'], public.sim_rank(p_solved, p_rate)),
    case when public.sim_my_units() < 5 then 1 when public.sim_my_units() < 8 then 2 when public.sim_my_units() < 10 then 3 else 5 end)];
$$;

do $do$
declare d text; n text;
begin
  -- 1. unlock threshold 10 -> 3
  d := pg_get_functiondef('public.sim_status()'::regprocedure);
  n := replace(d, '''required'', 10,', '''required'', 3, ''tiers'', jsonb_build_object(''junior'', 5, ''middle'', 8, ''senior'', 10),');
  if n = d then raise exception 'sim_status: pattern not found'; end if;
  execute n;

  d := pg_get_functiondef('public.sim_check_field(text)'::regprocedure);
  n := replace(replace(d, 'f.units >= 10', 'f.units >= 3'), 'at least 10 units', 'at least 3 units');
  if n = d then raise exception 'sim_check_field: pattern not found'; end if;
  execute n;

  -- 2. unit tiers inside the task delivery
  d := pg_get_functiondef('public.sim_deliver()'::regprocedure);
  n := d;
  n := replace(n, 'v_done int;', 'v_done int; v_units int; v_cap int;');
  n := replace(n, 'v_today := (now() at time zone v_tz)::date;',
    'v_today := (now() at time zone v_tz)::date;' || E'\n  v_units := public.sim_my_units();\n  v_cap := case when v_units < 5 then 1 when v_units < 8 then 2 else 3 end;');
  n := replace(n, 'order by abs(b.difficulty - least(3, 1 + v_done / 5))',
    'order by (b.difficulty > v_cap), abs(b.difficulty - least(v_cap, 1 + v_done / 5))');
  n := replace(n, 'if not exists (select 1 from public.sim_mails where user_id = p.user_id and big and created_at',
    'if v_units >= 8 and not exists (select 1 from public.sim_mails where user_id = p.user_id and big and created_at');
  n := replace(n, 'if p.incident_at <= now() and coalesce(', 'if v_units >= 5 and p.incident_at <= now() and coalesce(');
  if position('v_cap' in n) = 0 or position('v_units >= 8' in n) = 0 or position('v_units >= 5' in n) = 0
     or position('(b.difficulty > v_cap)' in n) = 0 or position('v_units := ' in n) = 0 then
    raise exception 'sim_deliver: a pattern was not found';
  end if;
  execute n;

  -- 3. rank held back by units, and units shown in the career data
  d := pg_get_functiondef('public.sim_career()'::regprocedure);
  n := replace(d, 'public.sim_rank(r.solved, v_rate)', 'public.sim_rank_capped(r.solved, v_rate)');
  n := replace(n, 'return jsonb_build_object(''total'', r.total,', 'return jsonb_build_object(''units'', public.sim_my_units(), ''raw_rank'', public.sim_rank(r.solved, v_rate), ''total'', r.total,');
  if position('sim_rank_capped' in n) = 0 or position('raw_rank' in n) = 0 then raise exception 'sim_career: a pattern was not found'; end if;
  execute n;
end $do$;

revoke all on function public.sim_my_units(), public.sim_rank_capped(int, int) from public, anon, authenticated;
