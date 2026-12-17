-- Code-only unlock for an admin who is still signed in (the panel asks it on every new visit).
-- Shares the fail counter and the 15 minute lock with the login form.
create or replace function public.admin_unlock(p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare r admin_logins;
begin
  perform admin_guard();
  select * into r from admin_logins where user_id = auth.uid() for update;
  if not found then return 'wrong'; end if;
  if r.locked_until > now() then return 'locked'; end if;
  if char_length(coalesce(p_code, '')) <= 100 and r.code_hash = crypt(p_code, r.code_hash) then
    update admin_logins set fails = 0, locked_until = null where user_id = r.user_id;
    return 'ok';
  end if;
  update admin_logins
  set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end
  where user_id = r.user_id;
  return 'wrong';
end $$;
revoke execute on function public.admin_unlock(text) from public, anon;
grant execute on function public.admin_unlock(text) to authenticated;
