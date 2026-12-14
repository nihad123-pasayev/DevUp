alter table public.study_goals drop constraint study_goals_pkey,
  add constraint study_goals_pkey primary key (user_id, roadmap_id);

create or replace function public.study_goals_limit()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if (select count(*) from public.study_goals where user_id = new.user_id and roadmap_id <> new.roadmap_id) >= 3 then
    raise exception 'GOAL_LIMIT';
  end if;
  return new;
end $$;
drop trigger if exists study_goals_limit on public.study_goals;
create trigger study_goals_limit before insert on public.study_goals
  for each row execute function public.study_goals_limit();
