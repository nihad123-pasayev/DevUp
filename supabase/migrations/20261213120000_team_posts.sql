-- "Find team" posts in Community: open roles, applications, group chat on accept.

alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check
  check (kind in ('question', 'experience', 'poll', 'team'));

-- Team posts are created only through create_team_post.
drop policy if exists "no direct team posts" on public.posts;
create policy "no direct team posts" on public.posts as restrictive
  for insert with check (kind <> 'team');

create or replace function public.trg_keep_team_kind() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.kind is distinct from old.kind and (new.kind = 'team' or old.kind = 'team') then
    raise exception 'The post type cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists posts_keep_team_kind on public.posts;
create trigger posts_keep_team_kind before update on public.posts
  for each row execute function public.trg_keep_team_kind();

create table if not exists public.team_posts (
  post_id         uuid primary key references public.posts(id) on delete cascade,
  owner_role      text not null check (owner_role in
    ('Frontend','Backend','UI/UX Design','Mobile','Data','Cybersecurity','DevOps','AI')),
  conversation_id uuid references public.conversations(id) on delete set null,
  closed          boolean not null default false
);

create table if not exists public.team_roles (
  post_id uuid not null references public.team_posts(post_id) on delete cascade,
  role    text not null check (role in
    ('Frontend','Backend','UI/UX Design','Mobile','Data','Cybersecurity','DevOps','AI')),
  spots   int not null check (spots between 1 and 3),
  filled  int not null default 0 check (filled >= 0 and filled <= spots),
  primary key (post_id, role)
);

create table if not exists public.team_applications (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null,
  note       text not null default '' check (char_length(note) <= 300),
  status     text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  unique (post_id, user_id),
  foreign key (post_id, role) references public.team_roles(post_id, role) on delete cascade
);
create index if not exists team_applications_user_idx on public.team_applications (user_id);

alter table public.team_posts enable row level security;
alter table public.team_roles enable row level security;
alter table public.team_applications enable row level security;

create policy "read team posts" on public.team_posts for select using (true);
create policy "read team roles" on public.team_roles for select using (true);
create policy "read own or received applications" on public.team_applications for select
  using (user_id = (select auth.uid())
         or exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
create policy "mfa required" on public.team_posts as restrictive
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.team_roles as restrictive
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.team_applications as restrictive
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

create or replace function public.create_team_post(
  p_title text, p_body text, p_field text, p_tags text[], p_images text[],
  p_owner_role text, p_roles jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_name text;
  v_id uuid;
  r record;
  v_count int := 0;
  v_spots int := 0;
begin
  if v_me is null or not public.mfa_ok() then raise exception 'Not signed in'; end if;
  if char_length(v_title) < 5 or char_length(v_title) > 150 then
    raise exception 'The project name must be 5 to 150 characters';
  end if;
  if char_length(v_body) < 20 or char_length(v_body) > 3000 then
    raise exception 'Describe the idea in 20 to 3000 characters';
  end if;
  perform pg_advisory_xact_lock(hashtext('team:' || v_me::text));
  if exists (select 1 from public.posts p join public.team_posts t on t.post_id = p.id
             where p.user_id = v_me and not t.closed) then
    raise exception 'You already have an open team post. Close it first.';
  end if;
  if (select count(*) from public.posts where user_id = v_me and kind = 'team'
        and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can create up to 3 team posts per day';
  end if;
  if jsonb_typeof(p_roles) is distinct from 'array' then raise exception 'Choose at least one role'; end if;

  select coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1))
    into v_name from auth.users u where u.id = v_me;

  insert into public.posts (user_id, kind, title, body, field, tags, author_name, images)
  values (v_me, 'team', v_title, v_body, p_field, coalesce(p_tags, '{}'), v_name, coalesce(p_images, '{}'))
  returning id into v_id;
  insert into public.team_posts (post_id, owner_role) values (v_id, p_owner_role);

  for r in select * from jsonb_to_recordset(p_roles) as x(role text, spots int) loop
    insert into public.team_roles (post_id, role, spots) values (v_id, r.role, r.spots);
    v_count := v_count + 1;
    v_spots := v_spots + r.spots;
  end loop;
  if v_count < 1 then raise exception 'Choose at least one role'; end if;
  if v_spots > 8 then raise exception 'A team can look for up to 8 people'; end if;
  return v_id;
end $$;

create or replace function public.apply_to_team(p_post uuid, p_role text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_owner uuid;
  v_title text;
  v_closed boolean;
  v_note text := btrim(coalesce(p_note, ''));
  v_name text;
begin
  if v_me is null or not public.mfa_ok() then raise exception 'Not signed in'; end if;
  select p.user_id, p.title, t.closed into v_owner, v_title, v_closed
    from public.posts p join public.team_posts t on t.post_id = p.id where p.id = p_post;
  if v_owner is null then raise exception 'Team post not found'; end if;
  if v_owner = v_me then raise exception 'This is your own team'; end if;
  if v_closed then raise exception 'This team is closed'; end if;
  if not exists (select 1 from public.team_roles where post_id = p_post and role = p_role and filled < spots) then
    raise exception 'This role is already filled';
  end if;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_owner and b.blocked_id = v_me)
                or (b.blocker_id = v_me and b.blocked_id = v_owner)) then
    raise exception 'You cannot apply to this team';
  end if;
  if char_length(v_note) > 300 then raise exception 'The note can be up to 300 characters'; end if;
  if exists (select 1 from public.team_applications where post_id = p_post and user_id = v_me) then
    raise exception 'You have already applied';
  end if;
  perform pg_advisory_xact_lock(hashtext('team-apply:' || v_me::text));
  if (select count(*) from public.team_applications where user_id = v_me and status = 'pending') >= 5 then
    raise exception 'You can have up to 5 pending applications';
  end if;
  insert into public.team_applications (post_id, user_id, role, note) values (p_post, v_me, p_role, v_note);

  select coalesce(full_name, username, 'Someone') into v_name from public.profiles where id = v_me;
  perform public.notify_social(v_owner, v_me, 'team_apply', 'New team application',
    v_name || ' wants to join "' || left(v_title, 60) || '"', '/community?post=' || p_post, p_post);
end $$;

create or replace function public.cancel_team_application(p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.mfa_ok() then raise exception 'Not signed in'; end if;
  delete from public.team_applications
   where post_id = p_post and user_id = auth.uid() and status = 'pending';
end $$;

create or replace function public.decide_team_application(p_app uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  a public.team_applications;
  t public.team_posts;
  v_owner uuid;
  v_title text;
  v_cid uuid;
  v_uname text;
begin
  if v_me is null or not public.mfa_ok() then raise exception 'Not signed in'; end if;
  select * into a from public.team_applications where id = p_app;
  if a.id is null then raise exception 'Application not found'; end if;
  -- lock the team so two accepts cannot take the same spot
  select * into t from public.team_posts where post_id = a.post_id for update;
  select user_id, title into v_owner, v_title from public.posts where id = a.post_id;
  if v_owner is distinct from v_me then raise exception 'Only the team owner can decide'; end if;
  select * into a from public.team_applications where id = p_app for update;
  if a.id is null or a.status <> 'pending' then raise exception 'Already decided'; end if;

  if not p_accept then
    update public.team_applications set status = 'rejected' where id = a.id;
    return;
  end if;

  if t.closed then raise exception 'This team is closed'; end if;
  update public.team_roles set filled = filled + 1
   where post_id = a.post_id and role = a.role and filled < spots;
  if not found then raise exception 'This role is already filled'; end if;

  v_cid := t.conversation_id;
  if v_cid is null then
    insert into public.conversations (kind, title, created_by)
    values ('group', btrim(left(v_title, 60)), v_me) returning id into v_cid;
    insert into public.conversation_members (conversation_id, user_id, role) values (v_cid, v_me, 'admin');
    insert into public.messages (conversation_id, sender_id, kind, body)
    values (v_cid, v_me, 'system', 'created the group');
    update public.team_posts set conversation_id = v_cid where post_id = a.post_id;
  else
    insert into public.conversation_members (conversation_id, user_id, role)
    values (v_cid, v_me, 'admin') on conflict do nothing;
  end if;
  insert into public.conversation_members (conversation_id, user_id)
  values (v_cid, a.user_id) on conflict do nothing;
  select username into v_uname from public.profiles where id = a.user_id;
  insert into public.messages (conversation_id, sender_id, kind, body)
  values (v_cid, v_me, 'system', 'added ' || coalesce('@' || v_uname, 'a new member'));

  update public.team_applications set status = 'accepted' where id = a.id;
  if not exists (select 1 from public.team_roles where post_id = a.post_id and filled < spots) then
    update public.team_posts set closed = true where post_id = a.post_id;
  end if;

  perform public.notify_social(a.user_id, v_me, 'team_accept', 'You joined a team',
    'You were accepted to "' || left(v_title, 60) || '"', '/messages?c=' || v_cid, a.post_id);
end $$;

create or replace function public.set_team_closed(p_post uuid, p_closed boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null or not public.mfa_ok() then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.posts where id = p_post and user_id = v_me and kind = 'team') then
    raise exception 'Team post not found';
  end if;
  if not p_closed then
    perform pg_advisory_xact_lock(hashtext('team:' || v_me::text));
    if exists (select 1 from public.posts p join public.team_posts t on t.post_id = p.id
               where p.user_id = v_me and p.id <> p_post and not t.closed) then
      raise exception 'You already have an open team post. Close it first.';
    end if;
    if not exists (select 1 from public.team_roles where post_id = p_post and filled < spots) then
      raise exception 'All roles are filled';
    end if;
  end if;
  update public.team_posts set closed = p_closed where post_id = p_post;
end $$;

-- Applications for one team, as seen by the caller: the owner sees all of them,
-- everyone else sees only their own.
create or replace function public.team_applicants(p_post uuid)
returns table (id uuid, user_id uuid, name text, username text, role text, note text,
               status text, units int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.user_id, coalesce(pr.full_name, pr.username, 'Someone'), pr.username,
         a.role, a.note, a.status,
         (select count(*)::int from (
            select l.stage_id from public.lessons l
              left join public.user_progress up
                on up.lesson_id = l.id and up.user_id = a.user_id and up.status = 'completed'
             group by l.stage_id
            having count(*) = count(up.lesson_id)) u),
         a.created_at
    from public.team_applications a
    join public.posts p on p.id = a.post_id
    left join public.profiles pr on pr.id = a.user_id
   where a.post_id = p_post
     and public.mfa_ok()
     and (p.user_id = auth.uid() or a.user_id = auth.uid())
   order by a.created_at;
$$;

revoke all on function public.create_team_post(text,text,text,text[],text[],text,jsonb) from public, anon;
revoke all on function public.apply_to_team(uuid,text,text) from public, anon;
revoke all on function public.cancel_team_application(uuid) from public, anon;
revoke all on function public.decide_team_application(uuid,boolean) from public, anon;
revoke all on function public.set_team_closed(uuid,boolean) from public, anon;
revoke all on function public.team_applicants(uuid) from public, anon;
grant execute on function public.create_team_post(text,text,text,text[],text[],text,jsonb) to authenticated;
grant execute on function public.apply_to_team(uuid,text,text) to authenticated;
grant execute on function public.cancel_team_application(uuid) to authenticated;
grant execute on function public.decide_team_application(uuid,boolean) to authenticated;
grant execute on function public.set_team_closed(uuid,boolean) to authenticated;
grant execute on function public.team_applicants(uuid) to authenticated;
