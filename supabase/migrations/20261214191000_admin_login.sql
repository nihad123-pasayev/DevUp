-- Username + code login for the admin panel. Only the admin-login edge function can check a code.
create table if not exists public.admin_logins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  code_hash text not null,
  fails int not null default 0,
  locked_until timestamptz
);
alter table public.admin_logins enable row level security;

-- run by hand in the SQL editor: makes the account an admin and sets its username and code
create or replace function public.admin_setup(p_email text, p_username text, p_code text)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_id uuid;
begin
  if char_length(coalesce(p_code, '')) < 8 then raise exception 'The code needs at least 8 characters'; end if;
  if char_length(btrim(coalesce(p_username, ''))) < 3 then raise exception 'The username needs at least 3 characters'; end if;
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email));
  if v_id is null then raise exception 'No account with this email'; end if;
  insert into app_admins (user_id) select v_id where not exists (select 1 from app_admins where user_id = v_id);
  insert into admin_logins (user_id, username, code_hash)
  values (v_id, lower(btrim(p_username)), crypt(p_code, gen_salt('bf', 10)))
  on conflict (user_id) do update
    set username = excluded.username, code_hash = excluded.code_hash, fails = 0, locked_until = null;
  return 'Admin is ready';
end $$;

-- returns the admin's id, or null; five wrong codes lock the login for 15 minutes
create or replace function public.admin_check_login(p_username text, p_code text)
returns uuid language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare r admin_logins;
begin
  select * into r from admin_logins where username = lower(btrim(p_username)) for update;
  if not found or r.locked_until > now() then return null; end if;
  if r.code_hash = crypt(p_code, r.code_hash) and exists (select 1 from app_admins where user_id = r.user_id) then
    update admin_logins set fails = 0, locked_until = null where user_id = r.user_id;
    return r.user_id;
  end if;
  update admin_logins
  set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end
  where user_id = r.user_id;
  return null;
end $$;

revoke all on function public.admin_setup(text, text, text) from public, anon, authenticated;
revoke all on function public.admin_check_login(text, text) from public, anon, authenticated;
grant execute on function public.admin_check_login(text, text) to service_role;
