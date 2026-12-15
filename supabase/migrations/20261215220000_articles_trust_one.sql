-- Trusted author: 1 published article is enough (was 3).
do $$
declare d text; n text;
begin
  for n in select unnest(array['save_article', 'save_external_article']) loop
    select pg_get_functiondef(p.oid) into d from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = n;
    if position($q$and id <> a.id) >= 3 then$q$ in d) = 0 then raise exception 'pattern missing in %', n; end if;
    d := replace(d, $q$and id <> a.id) >= 3 then$q$, $q$and id <> a.id) >= 1 then$q$);
    execute d;
  end loop;
end $$;
