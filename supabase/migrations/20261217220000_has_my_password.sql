-- Google/GitHub accounts get no "email" identity when a password is created, so ask the account itself.
create or replace function public.has_my_password()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(u.encrypted_password, '') <> '' from auth.users u where u.id = auth.uid()), false);
$$;
revoke all on function public.has_my_password() from public, anon;
grant execute on function public.has_my_password() to authenticated;
