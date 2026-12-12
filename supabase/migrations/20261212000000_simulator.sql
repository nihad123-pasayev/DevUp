-- Company simulator: one company per user, protected by a 6-digit code (stored as a hash).
create table if not exists public.simulator_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  company_name text not null check (char_length(company_name) between 2 and 40),
  field text not null,
  pin_hash text not null,
  failed int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
-- No policies on purpose: the table is reachable only through the functions below.
alter table public.simulator_profiles enable row level security;
revoke all on public.simulator_profiles from anon, authenticated;

-- Fully completed units per field (Mobile: the better of the two tracks)
create or replace function public.sim_field_units()
returns table (field text, units int) language sql stable security definer set search_path = public as $$
  with done as (select lesson_id from public.my_completed_items),
  st as (
    select r.id as roadmap_id, r.field, s.id, bool_and(d.lesson_id is not null) as ok
      from public.roadmaps r
      join public.stages s on s.roadmap_id = r.id
      join public.lessons l on l.stage_id = s.id
      left join done d on d.lesson_id = l.id
     group by r.id, r.field, s.id
  ),
  per as (select st.field, st.roadmap_id, count(*) filter (where ok)::int as n from st group by 1, 2)
  select per.field, max(per.n) from per group by per.field;
$$;

create or replace function public.sim_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.simulator_profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into v from public.simulator_profiles where user_id = auth.uid();
  return jsonb_build_object(
    'exists', v.user_id is not null,
    'company', v.company_name,
    'field', v.field,
    'required', 10,
    'units', (select coalesce(jsonb_object_agg(f.field, f.units), '{}'::jsonb) from public.sim_field_units() f));
end $$;

create or replace function public.sim_check_field(p_field text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.sim_field_units() f where f.field = p_field and f.units >= 10) then
    raise exception 'Finish at least 10 units in this field first';
  end if;
end $$;

create or replace function public.sim_create(p_pin text, p_company text, p_field text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_pin !~ '^[0-9]{6}$' then raise exception 'The code must be 6 digits'; end if;
  if char_length(btrim(p_company)) not between 2 and 40 then raise exception 'Company name must be 2-40 characters'; end if;
  perform public.sim_check_field(p_field);
  insert into public.simulator_profiles (user_id, company_name, field, pin_hash)
  values (auth.uid(), btrim(p_company), p_field, crypt(p_pin, gen_salt('bf')));
end $$;

-- 5 wrong codes lock the screen for 60 seconds
create or replace function public.sim_unlock(p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v public.simulator_profiles;
begin
  select * into v from public.simulator_profiles where user_id = auth.uid() for update;
  if v.user_id is null then raise exception 'no simulator'; end if;
  if v.locked_until is not null and v.locked_until > now() then
    return jsonb_build_object('ok', false, 'wait', ceil(extract(epoch from v.locked_until - now())));
  end if;
  if v.pin_hash = crypt(p_pin, v.pin_hash) then
    update public.simulator_profiles set failed = 0, locked_until = null where user_id = v.user_id;
    return jsonb_build_object('ok', true);
  end if;
  if v.failed + 1 >= 5 then
    update public.simulator_profiles set failed = 0, locked_until = now() + interval '60 seconds' where user_id = v.user_id;
    return jsonb_build_object('ok', false, 'wait', 60);
  end if;
  update public.simulator_profiles set failed = v.failed + 1 where user_id = v.user_id;
  return jsonb_build_object('ok', false, 'left', 4 - v.failed);
end $$;

-- "Forgot code": the learner is already signed in to DevUp, so the account is the proof
create or replace function public.sim_reset_pin(p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_pin !~ '^[0-9]{6}$' then raise exception 'The code must be 6 digits'; end if;
  update public.simulator_profiles set pin_hash = crypt(p_pin, gen_salt('bf')), failed = 0, locked_until = null
   where user_id = auth.uid();
end $$;

create or replace function public.sim_update(p_company text, p_field text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(p_company)) not between 2 and 40 then raise exception 'Company name must be 2-40 characters'; end if;
  perform public.sim_check_field(p_field);
  update public.simulator_profiles set company_name = btrim(p_company), field = p_field where user_id = auth.uid();
end $$;

revoke all on function public.sim_field_units(), public.sim_check_field(text), public.sim_status(),
  public.sim_create(text, text, text), public.sim_unlock(text), public.sim_reset_pin(text), public.sim_update(text, text)
  from public, anon;
revoke all on function public.sim_field_units(), public.sim_check_field(text) from authenticated;
grant execute on function public.sim_status(), public.sim_create(text, text, text), public.sim_unlock(text),
  public.sim_reset_pin(text), public.sim_update(text, text) to authenticated;
