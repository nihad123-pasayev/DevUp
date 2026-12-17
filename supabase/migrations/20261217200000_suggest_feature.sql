-- Ideas for the vote list come only from the "Suggest a feature" box next to the list.
create or replace function public.suggest_feature(p_text text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  txt text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  fid uuid;
begin
  if uid is null then raise exception 'Please log in.'; end if;
  if char_length(txt) < 3 or char_length(txt) > 120 or not public.is_acceptable_idea(txt) then
    return 'invalid';
  end if;

  select id into fid from public.feature_requests where lower(title) = lower(txt) limit 1;
  if fid is null then
    -- one person cannot flood the review queue
    if (select count(*) from public.feature_requests
        where created_by = uid and created_at > now() - interval '1 day') >= 3 then
      return 'limit';
    end if;
    insert into public.feature_requests (title, created_by, status)
    values (txt, uid, 'pending') returning id into fid;
  end if;

  insert into public.feature_votes (feature_id, user_id) values (fid, uid) on conflict do nothing;
  return 'ok';
end;
$$;

revoke all on function public.suggest_feature(text) from public, anon;
grant execute on function public.suggest_feature(text) to authenticated;
