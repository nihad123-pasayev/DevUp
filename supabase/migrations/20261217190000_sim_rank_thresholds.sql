-- Each promotion needs many more tasks than the one before.
create or replace function public.sim_rank(p_solved integer, p_rate integer) returns text
language sql immutable set search_path = public as $$
  select case
    when p_solved >= 300 and p_rate >= 80 then 'Lead'
    when p_solved >= 150 and p_rate >= 70 then 'Senior'
    when p_solved >= 75 and p_rate >= 60 then 'Middle'
    when p_solved >= 25 then 'Junior'
    else 'Intern' end;
$$;
