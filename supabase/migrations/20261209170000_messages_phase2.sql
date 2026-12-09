-- Messages: 1-to-1 chats, groups, files, seen, blocks, reports, realtime.
-- All writes to conversations / members go through SECURITY DEFINER functions;
-- tables only have SELECT (and own-message INSERT/DELETE) policies.

-- ---------------------------------------------------------------------------
-- Who may start a chat with me: everyone | mutual (default) | nobody
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists dm_privacy text not null default 'mutual'
  check (dm_privacy in ('everyone', 'mutual', 'nobody'));

-- ---------------------------------------------------------------------------
-- user_blocks
-- ---------------------------------------------------------------------------
create table public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
create policy "mfa required" on public.user_blocks
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read own blocks" on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy "block as me" on public.user_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "unblock as me" on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- conversations, members, messages
-- ---------------------------------------------------------------------------
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('direct', 'group')),
  title           text check (title is null or char_length(btrim(title)) between 1 and 60),
  direct_key      text unique,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (
    (kind = 'direct' and direct_key is not null and title is null) or
    (kind = 'group' and direct_key is null and title is not null)
  )
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            text not null default 'member' check (role in ('admin', 'member')),
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references auth.users(id) on delete cascade,
  kind            text not null default 'user' check (kind in ('user', 'system')),
  body            text not null default '' check (char_length(body) <= 2000),
  attachment_path text,
  attachment_name text check (attachment_name is null or char_length(attachment_name) <= 120),
  attachment_type text check (attachment_type is null or attachment_type in ('image', 'pdf')),
  attachment_size integer check (attachment_size is null or attachment_size <= 5242880),
  created_at      timestamptz not null default now(),
  check (char_length(btrim(body)) > 0 or attachment_path is not null),
  check (attachment_path is null or attachment_path like conversation_id::text || '/%')
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

-- Membership check used by RLS (SECURITY DEFINER avoids recursive policies).
create or replace function public.is_conversation_member(p_cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = p_cid and user_id = auth.uid()
  );
$$;
revoke all on function public.is_conversation_member(uuid) from public, anon;
grant execute on function public.is_conversation_member(uuid) to authenticated;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

create policy "mfa required" on public.conversations
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.conversation_members
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.messages
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

create policy "members read conversations" on public.conversations
  for select to authenticated using (public.is_conversation_member(id));
create policy "members read members" on public.conversation_members
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "members read messages" on public.messages
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "members send messages" on public.messages
  for insert to authenticated
  with check (sender_id = (select auth.uid()) and kind = 'user' and public.is_conversation_member(conversation_id));
create policy "delete own messages" on public.messages
  for delete to authenticated
  using (sender_id = (select auth.uid()) and kind = 'user');

-- ---------------------------------------------------------------------------
-- can_message: block + privacy rules (internal helper, not callable by clients)
-- ---------------------------------------------------------------------------
create or replace function public.can_message(p_from uuid, p_to uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_from <> p_to
    and exists (select 1 from public.profiles where id = p_to)
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = p_to and b.blocked_id = p_from)
         or (b.blocker_id = p_from and b.blocked_id = p_to)
    )
    and case (select dm_privacy from public.profiles where id = p_to)
          when 'everyone' then true
          when 'mutual' then
            exists (select 1 from public.follows where follower_id = p_from and following_id = p_to)
            and exists (select 1 from public.follows where follower_id = p_to and following_id = p_from)
          else false
        end;
$$;
revoke all on function public.can_message(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triggers on messages
-- ---------------------------------------------------------------------------
create or replace function public.trg_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'system' then return new; end if;

  if (select count(*) from public.messages
        where sender_id = new.sender_id and kind = 'user'
          and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You are sending messages too fast. Wait a moment.';
  end if;

  if exists (
    select 1
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id and m.user_id <> new.sender_id
    join public.user_blocks b on (b.blocker_id = m.user_id and b.blocked_id = new.sender_id)
                              or (b.blocker_id = new.sender_id and b.blocked_id = m.user_id)
    where c.id = new.conversation_id and c.kind = 'direct'
  ) then
    raise exception 'You cannot message this user.';
  end if;
  return new;
end;
$$;
create trigger messages_before_insert
  before insert on public.messages
  for each row execute function public.trg_messages_before_insert();

create or replace function public.trg_messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;
create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.trg_messages_after_insert();

-- ---------------------------------------------------------------------------
-- Chats
-- ---------------------------------------------------------------------------
create or replace function public.start_direct_chat(p_username text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_other uuid;
  v_key text;
  v_cid uuid;
  v_privacy text;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  select id, dm_privacy into v_other, v_privacy from public.profiles where lower(username) = lower(btrim(p_username));
  if v_other is null then raise exception 'User not found'; end if;
  if v_other = v_me then raise exception 'You cannot message yourself'; end if;

  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_other and b.blocked_id = v_me) or (b.blocker_id = v_me and b.blocked_id = v_other)) then
    raise exception 'You cannot message this user';
  end if;

  v_key := least(v_me::text, v_other::text) || ':' || greatest(v_me::text, v_other::text);
  select id into v_cid from public.conversations where direct_key = v_key;
  if v_cid is not null then return v_cid; end if;

  if not public.can_message(v_me, v_other) then
    if v_privacy = 'nobody' then
      raise exception 'This user does not accept new messages';
    end if;
    raise exception 'This user only accepts messages from people they follow back. Follow each other first';
  end if;

  insert into public.conversations (kind, direct_key, created_by) values ('direct', v_key, v_me)
  on conflict (direct_key) do nothing
  returning id into v_cid;
  if v_cid is null then
    select id into v_cid from public.conversations where direct_key = v_key;
    return v_cid;
  end if;
  insert into public.conversation_members (conversation_id, user_id) values (v_cid, v_me), (v_cid, v_other);
  return v_cid;
end;
$$;

create or replace function public.create_group(p_title text, p_usernames text[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_cid uuid;
  v_uname text;
  v_uid uuid;
  v_seen uuid[];
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception 'Group name must be 1 to 60 characters';
  end if;
  if coalesce(array_length(p_usernames, 1), 0) < 1 then raise exception 'Add at least one member'; end if;
  if array_length(p_usernames, 1) > 19 then raise exception 'A group can have up to 20 members'; end if;
  if (select count(*) from public.conversations
        where created_by = v_me and kind = 'group' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You can create up to 5 groups per day';
  end if;

  v_seen := array[v_me];
  insert into public.conversations (kind, title, created_by) values ('group', v_title, v_me) returning id into v_cid;
  insert into public.conversation_members (conversation_id, user_id, role) values (v_cid, v_me, 'admin');

  foreach v_uname in array p_usernames loop
    select id into v_uid from public.profiles where lower(username) = lower(btrim(v_uname));
    if v_uid is null then raise exception 'User @% not found', v_uname; end if;
    if v_uid = any (v_seen) then continue; end if;
    if not public.can_message(v_me, v_uid) then
      raise exception 'You cannot add @% to a group (privacy settings)', v_uname;
    end if;
    v_seen := v_seen || v_uid;
    insert into public.conversation_members (conversation_id, user_id) values (v_cid, v_uid);
  end loop;

  if cardinality(v_seen) < 2 then raise exception 'Add at least one member'; end if;
  insert into public.messages (conversation_id, sender_id, kind, body) values (v_cid, v_me, 'system', 'created the group');
  return v_cid;
end;
$$;

create or replace function public.add_group_members(p_cid uuid, p_usernames text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_uname text;
  v_uid uuid;
  v_added text[] := '{}';
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.conversations where id = p_cid and kind = 'group') then
    raise exception 'Group not found';
  end if;
  if not exists (select 1 from public.conversation_members
                 where conversation_id = p_cid and user_id = v_me and role = 'admin') then
    raise exception 'Only group admins can add members';
  end if;

  foreach v_uname in array coalesce(p_usernames, '{}') loop
    select id into v_uid from public.profiles where lower(username) = lower(btrim(v_uname));
    if v_uid is null then raise exception 'User @% not found', v_uname; end if;
    if exists (select 1 from public.conversation_members where conversation_id = p_cid and user_id = v_uid) then
      continue;
    end if;
    if (select count(*) from public.conversation_members where conversation_id = p_cid) >= 20 then
      raise exception 'A group can have up to 20 members';
    end if;
    if not public.can_message(v_me, v_uid) then
      raise exception 'You cannot add @% to a group (privacy settings)', v_uname;
    end if;
    insert into public.conversation_members (conversation_id, user_id) values (p_cid, v_uid);
    v_added := v_added || ('@' || lower(btrim(v_uname)));
  end loop;

  if cardinality(v_added) > 0 then
    insert into public.messages (conversation_id, sender_id, kind, body)
    values (p_cid, v_me, 'system', 'added ' || array_to_string(v_added, ', '));
  end if;
end;
$$;

create or replace function public.remove_group_member(p_cid uuid, p_username text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_uid uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.conversation_members
                 where conversation_id = p_cid and user_id = v_me and role = 'admin')
     or not exists (select 1 from public.conversations where id = p_cid and kind = 'group') then
    raise exception 'Only group admins can remove members';
  end if;
  select id into v_uid from public.profiles where lower(username) = lower(btrim(p_username));
  if v_uid is null or v_uid = v_me then raise exception 'Cannot remove this member'; end if;
  delete from public.conversation_members where conversation_id = p_cid and user_id = v_uid;
  insert into public.messages (conversation_id, sender_id, kind, body)
  values (p_cid, v_me, 'system', 'removed @' || lower(btrim(p_username)));
end;
$$;

create or replace function public.leave_conversation(p_cid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_next uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.conversations where id = p_cid and kind = 'group') then
    raise exception 'Only groups can be left';
  end if;
  if not exists (select 1 from public.conversation_members where conversation_id = p_cid and user_id = v_me) then
    raise exception 'You are not in this group';
  end if;

  insert into public.messages (conversation_id, sender_id, kind, body) values (p_cid, v_me, 'system', 'left the group');
  delete from public.conversation_members where conversation_id = p_cid and user_id = v_me;

  if not exists (select 1 from public.conversation_members where conversation_id = p_cid) then
    delete from public.conversations where id = p_cid;
  elsif not exists (select 1 from public.conversation_members where conversation_id = p_cid and role = 'admin') then
    select user_id into v_next from public.conversation_members
      where conversation_id = p_cid order by joined_at limit 1;
    update public.conversation_members set role = 'admin' where conversation_id = p_cid and user_id = v_next;
  end if;
end;
$$;

create or replace function public.rename_group(p_cid uuid, p_title text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception 'Group name must be 1 to 60 characters';
  end if;
  if not exists (select 1 from public.conversation_members
                 where conversation_id = p_cid and user_id = v_me and role = 'admin')
     or not exists (select 1 from public.conversations where id = p_cid and kind = 'group') then
    raise exception 'Only group admins can rename the group';
  end if;
  update public.conversations set title = v_title where id = p_cid;
  insert into public.messages (conversation_id, sender_id, kind, body)
  values (p_cid, v_me, 'system', 'renamed the group to "' || v_title || '"');
end;
$$;

create or replace function public.mark_conversation_read(p_cid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.conversation_members
     set last_read_at = greatest(last_read_at, now())
   where conversation_id = p_cid and user_id = auth.uid();
$$;

create or replace function public.get_unread_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from public.messages m
  join public.conversation_members cm on cm.conversation_id = m.conversation_id and cm.user_id = auth.uid()
  where m.kind = 'user' and m.sender_id <> auth.uid() and m.created_at > cm.last_read_at;
$$;

create or replace function public.list_conversations()
returns table (
  id uuid, kind text, title text, last_message_at timestamptz,
  last_body text, last_kind text, last_has_attachment boolean, last_sender_id uuid,
  unread integer, member_count integer, my_role text,
  other_user_id uuid, other_username text, other_full_name text, other_avatar_url text
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.kind, c.title, c.last_message_at,
         lm.body, lm.kind, (lm.attachment_path is not null), lm.sender_id,
         (select count(*) from public.messages m
            where m.conversation_id = c.id and m.kind = 'user'
              and m.sender_id <> auth.uid() and m.created_at > cm.last_read_at)::int,
         (select count(*) from public.conversation_members x where x.conversation_id = c.id)::int,
         cm.role,
         o.id, o.username, o.full_name, o.avatar_url
  from public.conversation_members cm
  join public.conversations c on c.id = cm.conversation_id
  left join lateral (
    select m.body, m.kind, m.attachment_path, m.sender_id
    from public.messages m where m.conversation_id = c.id
    order by m.created_at desc limit 1
  ) lm on true
  left join lateral (
    select p.id, p.username, p.full_name, p.avatar_url
    from public.conversation_members x join public.profiles p on p.id = x.user_id
    where c.kind = 'direct' and x.conversation_id = c.id and x.user_id <> auth.uid()
    limit 1
  ) o on true
  where cm.user_id = auth.uid()
  order by c.last_message_at desc
  limit 100;
$$;

create or replace function public.get_conversation_members(p_cid uuid)
returns table (user_id uuid, username text, full_name text, avatar_url text, role text, last_read_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, p.username, p.full_name, p.avatar_url, m.role, m.last_read_at
  from public.conversation_members m
  join public.profiles p on p.id = m.user_id
  where m.conversation_id = p_cid and public.is_conversation_member(p_cid)
  order by m.joined_at;
$$;

-- ---------------------------------------------------------------------------
-- Reports (readable only from the Supabase dashboard / service role)
-- ---------------------------------------------------------------------------
create table public.message_reports (
  id               uuid primary key default gen_random_uuid(),
  message_id       uuid not null,
  conversation_id  uuid,
  reported_user_id uuid,
  reporter_id      uuid not null references auth.users(id) on delete cascade,
  reason           text not null check (char_length(reason) between 3 and 300),
  body_snapshot    text,
  attachment_path  text,
  created_at       timestamptz not null default now(),
  unique (message_id, reporter_id)
);
alter table public.message_reports enable row level security; -- no policies: only service role can read

create or replace function public.report_message(p_mid uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  m public.messages%rowtype;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  select * into m from public.messages where id = p_mid and kind = 'user';
  if not found or not public.is_conversation_member(m.conversation_id) then
    raise exception 'Message not found';
  end if;
  if m.sender_id = v_me then raise exception 'You cannot report your own message'; end if;
  insert into public.message_reports (message_id, conversation_id, reported_user_id, reporter_id, reason, body_snapshot, attachment_path)
  values (m.id, m.conversation_id, m.sender_id, v_me, left(btrim(p_reason), 300), m.body, m.attachment_path)
  on conflict (message_id, reporter_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: clients can only call the user-facing functions
-- ---------------------------------------------------------------------------
revoke all on function public.start_direct_chat(text) from public, anon;
revoke all on function public.create_group(text, text[]) from public, anon;
revoke all on function public.add_group_members(uuid, text[]) from public, anon;
revoke all on function public.remove_group_member(uuid, text) from public, anon;
revoke all on function public.leave_conversation(uuid) from public, anon;
revoke all on function public.rename_group(uuid, text) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.get_unread_count() from public, anon;
revoke all on function public.list_conversations() from public, anon;
revoke all on function public.get_conversation_members(uuid) from public, anon;
revoke all on function public.report_message(uuid, text) from public, anon;
grant execute on function public.start_direct_chat(text) to authenticated;
grant execute on function public.create_group(text, text[]) to authenticated;
grant execute on function public.add_group_members(uuid, text[]) to authenticated;
grant execute on function public.remove_group_member(uuid, text) to authenticated;
grant execute on function public.leave_conversation(uuid) to authenticated;
grant execute on function public.rename_group(uuid, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.get_unread_count() to authenticated;
grant execute on function public.list_conversations() to authenticated;
grant execute on function public.get_conversation_members(uuid) to authenticated;
grant execute on function public.report_message(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Private bucket for chat attachments (images + PDF, 5 MB). Only members of the
-- conversation (folder = conversation id) can read or upload; files are served
-- through short-lived signed URLs.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 5242880,
        array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

create policy "chat files read members" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat-files' and case
    when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
      then public.is_conversation_member(((storage.foldername(name))[1])::uuid)
    else false end);
create policy "chat files upload members" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat-files' and case
    when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
      then public.is_conversation_member(((storage.foldername(name))[1])::uuid)
    else false end);
create policy "chat files delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-files' and owner_id = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Realtime: new messages and read/membership changes reach connected members
-- (RLS still decides who receives each row).
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.messages, public.conversation_members;

-- ---------------------------------------------------------------------------
-- Data export now includes the user's own messages
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data_unchecked()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'exported_at', now(),
    'account', jsonb_build_object('id', auth.uid(), 'email', (select email from auth.users where id = auth.uid())),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'progress', (select coalesce(jsonb_agg(jsonb_build_object('lesson', l.title, 'code', l.code, 'status', up.status, 'completed_at', up.completed_at)), '[]'::jsonb)
                 from public.user_progress up join public.lessons l on l.id = up.lesson_id where up.user_id = auth.uid()),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) - 'user_id'), '[]'::jsonb) from public.notes n where n.user_id = auth.uid()),
    'collections', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id'), '[]'::jsonb) from public.collections c where c.user_id = auth.uid()),
    'saved_items', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from public.saved_items s where s.user_id = auth.uid()),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) - 'user_id'), '[]'::jsonb) from public.posts p where p.user_id = auth.uid()),
    'answers', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id'), '[]'::jsonb) from public.answers a where a.user_id = auth.uid()),
    'certificates', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id'), '[]'::jsonb) from public.certificates c where c.user_id = auth.uid()),
    'project_submissions', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from public.project_submissions s where s.user_id = auth.uid()),
    'quiz_attempts', (select coalesce(jsonb_agg(to_jsonb(q) - 'user_id'), '[]'::jsonb) from public.quiz_attempts q where q.user_id = auth.uid()),
    'profile_posts', (select coalesce(jsonb_agg(to_jsonb(pp) - 'user_id'), '[]'::jsonb) from public.profile_posts pp where pp.user_id = auth.uid()),
    'following', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'since', f.created_at)), '[]'::jsonb)
                  from public.follows f join public.profiles p on p.id = f.following_id where f.follower_id = auth.uid()),
    'followers_count', (select count(*) from public.follows f where f.following_id = auth.uid()),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'body', m.body,
                        'attachment', m.attachment_name, 'created_at', m.created_at) order by m.created_at), '[]'::jsonb)
                      from public.messages m where m.sender_id = auth.uid() and m.kind = 'user')
  );
$$;
