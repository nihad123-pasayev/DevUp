-- The nightly generator tops up every Simulator field, not only fields that already have a company.
-- Fields with learners: the unseen tasks of the neediest learner. Fields without: the whole bank.
create or replace function public.sim_bank_need()
returns table(field text, unseen integer) language sql stable security definer set search_path = public as $$
  select f.field, coalesce(
    (select min((select count(*) from public.sim_task_bank b
        where b.active and b.field = f.field and b.category <> 'incident' and coalesce(b.step->>'big', '') <> 'true'
          and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)))::int
       from public.simulator_profiles p where p.field = f.field),
    (select count(*) from public.sim_task_bank b
        where b.active and b.field = f.field and b.category <> 'incident' and coalesce(b.step->>'big', '') <> 'true')::int)
  from (values ('Web'), ('Backend'), ('Mobile'), ('Artificial Intelligence'), ('Cybersecurity'), ('Data'), ('DevOps & Cloud')) f(field);
$$;
