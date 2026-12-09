-- Optional manual approval of followers, plus removing followers
alter table public.profiles add column if not exists follow_approval boolean not null default false;

create table public.follow_requests (
  follower_id  uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follow_requests_following_idx on public.follow_requests (following_id, created_at desc);

alter table public.follow_requests enable row level security;
create policy "mfa required" on public.follow_requests
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read own requests" on public.follow_requests
  for select to authenticated
  using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));
-- no write policies: everything goes through the functions below

-- Following now goes through follow_user() so that approval cannot be bypassed.
drop policy if exists "follow as me" on public.follows;

-- Accepting a request must not notify the person who accepted it.
create or replace function public.trg_notify_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; un text;
begin
  if coalesce(current_setting('devup.quiet_follow', true), '') = '1' then return new; end if;
  select coalesce(full_name, username, 'Someone'), username into nm, un from public.profiles where id = new.follower_id;
  perform public.notify_social(new.following_id, new.follower_id, 'follow', 'New follower',
    nm || ' started following you', case when un is null then '/profile' else '/u/' || un end, null);
  return new;
end;
$$;

create or replace function public.follow_user(p_target uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_me uuid := auth.uid(); v_needs boolean; nm text;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if p_target is null or p_target = v_me then raise exception 'Invalid user'; end if;
  select follow_approval into v_needs from public.profiles where id = p_target;
  if not found then raise exception 'User not found'; end if;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_me and b.blocked_id = p_target)
                or (b.blocker_id = p_target and b.blocked_id = v_me)) then
    raise exception 'You cannot follow this person';
  end if;
  if exists (select 1 from public.follows where follower_id = v_me and following_id = p_target) then
    return 'following';
  end if;
  if (select count(*) from public.follows where follower_id = v_me and created_at > now() - interval '1 hour')
     + (select count(*) from public.follow_requests where follower_id = v_me and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many follows. Try again later.';
  end if;
  if coalesce(v_needs, false) then
    insert into public.follow_requests (follower_id, following_id) values (v_me, p_target) on conflict do nothing;
    select coalesce(full_name, username, 'Someone') into nm from public.profiles where id = v_me;
    perform public.notify_social(p_target, v_me, 'follow_request', 'Follow request',
      nm || ' wants to follow you', '/profile', null);
    return 'requested';
  end if;
  insert into public.follows (follower_id, following_id) values (v_me, p_target) on conflict do nothing;
  return 'following';
end;
$$;
revoke all on function public.follow_user(uuid) from public, anon;
grant execute on function public.follow_user(uuid) to authenticated;

create or replace function public.cancel_follow_request(p_target uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.follow_requests where follower_id = auth.uid() and following_id = p_target;
$$;
revoke all on function public.cancel_follow_request(uuid) from public, anon;
grant execute on function public.cancel_follow_request(uuid) to authenticated;

create or replace function public.get_follow_requests()
returns table (id uuid, username text, full_name text, avatar_url text, requested_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url, q.created_at
  from public.follow_requests q
  join public.profiles p on p.id = q.follower_id
  where auth.uid() is not null and q.following_id = auth.uid() and p.username is not null
  order by q.created_at desc
  limit 100;
$$;
revoke all on function public.get_follow_requests() from public, anon;
grant execute on function public.get_follow_requests() to authenticated;

create or replace function public.respond_follow_request(p_follower uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_me uuid := auth.uid(); nm text; un text;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  delete from public.follow_requests where follower_id = p_follower and following_id = v_me;
  if not found then return; end if;
  if p_accept then
    perform set_config('devup.quiet_follow', '1', true);
    insert into public.follows (follower_id, following_id) values (p_follower, v_me) on conflict do nothing;
    perform set_config('devup.quiet_follow', '', true);
    select coalesce(full_name, username, 'Someone'), username into nm, un from public.profiles where id = v_me;
    perform public.notify_social(p_follower, v_me, 'follow_accept', 'Follow request accepted',
      nm || ' accepted your follow request', case when un is null then '/profile' else '/u/' || un end, null);
  end if;
end;
$$;
revoke all on function public.respond_follow_request(uuid, boolean) from public, anon;
grant execute on function public.respond_follow_request(uuid, boolean) to authenticated;

create or replace function public.remove_follower(p_username text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.follows f
  using public.profiles p
  where p.username = lower(btrim(coalesce(p_username, '')))
    and f.follower_id = p.id and f.following_id = auth.uid();
$$;
revoke all on function public.remove_follower(text) from public, anon;
grant execute on function public.remove_follower(text) to authenticated;

-- Turning approval off accepts everyone who was waiting.
create or replace function public.trg_follow_approval_off()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('devup.quiet_follow', '1', true);
  insert into public.follows (follower_id, following_id)
  select follower_id, new.id from public.follow_requests where following_id = new.id
  on conflict do nothing;
  perform set_config('devup.quiet_follow', '', true);
  delete from public.follow_requests where following_id = new.id;
  return new;
end;
$$;
revoke all on function public.trg_follow_approval_off() from public, anon, authenticated;
create trigger profiles_follow_approval_off after update of follow_approval on public.profiles
  for each row when (old.follow_approval and not new.follow_approval)
  execute function public.trg_follow_approval_off();

-- Profile data: add "I asked to follow" and the number of pending requests
alter function public.get_public_profile(text) rename to get_public_profile_core;
revoke all on function public.get_public_profile_core(text) from public, anon, authenticated;
create function public.get_public_profile(p_username text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r jsonb; v_me uuid := auth.uid(); pid uuid;
begin
  r := public.get_public_profile_core(p_username);
  if r is null or r ? 'hidden' then return r; end if;
  pid := (r->>'id')::uuid;
  return r || jsonb_build_object(
    'follow_requested', exists (select 1 from public.follow_requests q where q.follower_id = v_me and q.following_id = pid),
    'pending_requests', case when pid = v_me then (select count(*) from public.follow_requests q where q.following_id = v_me) else 0 end
  );
end;
$$;
revoke all on function public.get_public_profile(text) from public, anon;
grant execute on function public.get_public_profile(text) to authenticated;
