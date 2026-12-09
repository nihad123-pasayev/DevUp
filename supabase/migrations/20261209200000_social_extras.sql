-- Social extras: shared posts + forward, mute/archive, delete chat / delete for me,
-- group admin tools, feed, post links in notifications, export of new data.

-- ---------------------------------------------------------------------------
-- messages: shared post card + forwarded flag
-- ---------------------------------------------------------------------------
alter table public.messages
  add column shared_post_id uuid references public.profile_posts(id) on delete set null,
  add column forwarded boolean not null default false;
create index messages_shared_post_idx on public.messages (shared_post_id) where shared_post_id is not null;

alter table public.messages drop constraint messages_check;
alter table public.messages add constraint messages_check
  check (char_length(btrim(body)) > 0 or attachment_path is not null or shared_post_id is not null);

-- ---------------------------------------------------------------------------
-- conversation_members: mute / archive / "deleted chat" marker
-- conversations: description + admins-only sending
-- ---------------------------------------------------------------------------
alter table public.conversation_members
  add column muted boolean not null default false,
  add column archived boolean not null default false,
  add column cleared_at timestamptz;

alter table public.conversations
  add column description text check (description is null or char_length(description) <= 200),
  add column admins_only boolean not null default false;

-- ---------------------------------------------------------------------------
-- message_hidden: "delete for me"
-- ---------------------------------------------------------------------------
create table public.message_hidden (
  user_id    uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
create index message_hidden_message_idx on public.message_hidden (message_id);
alter table public.message_hidden enable row level security;
create policy "mfa required" on public.message_hidden
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read my hidden" on public.message_hidden
  for select to authenticated using (user_id = (select auth.uid()));
create policy "hide for me" on public.message_hidden
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.messages m where m.id = message_id));
create policy "unhide for me" on public.message_hidden
  for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.can_read_message(p_cid uuid, p_mid uuid, p_created timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.conversation_members cm
                 where cm.conversation_id = p_cid and cm.user_id = auth.uid()
                   and (cm.cleared_at is null or p_created > cm.cleared_at))
     and not exists (select 1 from public.message_hidden h
                     where h.message_id = p_mid and h.user_id = auth.uid());
$$;
revoke all on function public.can_read_message(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.can_read_message(uuid, uuid, timestamptz) to authenticated;

drop policy "members read messages" on public.messages;
create policy "members read messages" on public.messages
  for select to authenticated
  using (public.can_read_message(conversation_id, id, created_at));

-- ---------------------------------------------------------------------------
-- Triggers: insert guard (admins-only, shared post), after insert (unarchive), update guard
-- ---------------------------------------------------------------------------
create or replace function public.trg_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind text;
  v_admins_only boolean;
  v_owner uuid;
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

  select c.kind, c.admins_only into v_kind, v_admins_only
  from public.conversations c where c.id = new.conversation_id;
  if v_kind = 'group' and v_admins_only and not exists (
    select 1 from public.conversation_members
    where conversation_id = new.conversation_id and user_id = new.sender_id and role = 'admin'
  ) then
    raise exception 'Only admins can send messages in this group.';
  end if;

  if new.shared_post_id is not null then
    select user_id into v_owner from public.profile_posts where id = new.shared_post_id;
    if v_owner is null or not public.profile_is_visible(v_owner) then
      raise exception 'This post is not available.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.trg_messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.conversation_members
     set archived = false
   where conversation_id = new.conversation_id and user_id <> new.sender_id
     and archived and not muted;
  return new;
end;
$$;

create or replace function public.trg_messages_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if (new.conversation_id, new.sender_id, new.kind, new.attachment_path, new.attachment_name,
      new.attachment_type, new.attachment_size, new.created_at, new.forwarded)
     is distinct from
     (old.conversation_id, old.sender_id, old.kind, old.attachment_path, old.attachment_name,
      old.attachment_type, old.attachment_size, old.created_at, old.forwarded) then
    raise exception 'Only the text of a message can be edited.';
  end if;
  -- reply_to / shared_post_id may only be cleared (the foreign keys do that on delete)
  if (new.reply_to is distinct from old.reply_to and new.reply_to is not null)
     or (new.shared_post_id is distinct from old.shared_post_id and new.shared_post_id is not null) then
    raise exception 'Only the text of a message can be edited.';
  end if;
  new.body := btrim(new.body);
  if new.body is not distinct from old.body then
    new.edited_at := old.edited_at;
    return new;
  end if;
  if old.created_at < now() - interval '48 hours' then
    raise exception 'Messages can only be edited for 48 hours.';
  end if;
  if new.body = '' and old.attachment_path is null and old.shared_post_id is null then
    raise exception 'A message cannot be empty.';
  end if;
  new.edited_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Unread count: ignore muted chats, deleted history and hidden messages
-- ---------------------------------------------------------------------------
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
  where m.kind = 'user' and m.sender_id <> auth.uid() and m.created_at > cm.last_read_at
    and not cm.muted
    and (cm.cleared_at is null or m.created_at > cm.cleared_at)
    and not exists (select 1 from public.message_hidden h where h.message_id = m.id and h.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- list_conversations (new columns -> drop and recreate)
-- ---------------------------------------------------------------------------
drop function public.list_conversations();
create function public.list_conversations()
returns table (
  id uuid, kind text, title text, last_message_at timestamptz,
  last_body text, last_kind text, last_has_attachment boolean, last_sender_id uuid,
  unread integer, member_count integer, my_role text,
  other_user_id uuid, other_username text, other_full_name text, other_avatar_url text,
  muted boolean, archived boolean, description text, admins_only boolean, last_has_post boolean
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
              and m.sender_id <> auth.uid() and m.created_at > cm.last_read_at
              and (cm.cleared_at is null or m.created_at > cm.cleared_at)
              and not exists (select 1 from public.message_hidden h where h.message_id = m.id and h.user_id = auth.uid()))::int,
         (select count(*) from public.conversation_members x where x.conversation_id = c.id)::int,
         cm.role,
         o.id, o.username, o.full_name, o.avatar_url,
         cm.muted, cm.archived, c.description, c.admins_only, (lm.shared_post_id is not null)
  from public.conversation_members cm
  join public.conversations c on c.id = cm.conversation_id
  left join lateral (
    select m.body, m.kind, m.attachment_path, m.sender_id, m.shared_post_id
    from public.messages m
    where m.conversation_id = c.id
      and (cm.cleared_at is null or m.created_at > cm.cleared_at)
      and not exists (select 1 from public.message_hidden h where h.message_id = m.id and h.user_id = auth.uid())
    order by m.created_at desc limit 1
  ) lm on true
  left join lateral (
    select p.id, p.username, p.full_name, p.avatar_url
    from public.conversation_members x join public.profiles p on p.id = x.user_id
    where c.kind = 'direct' and x.conversation_id = c.id and x.user_id <> auth.uid()
    limit 1
  ) o on true
  where cm.user_id = auth.uid()
    and (cm.cleared_at is null or c.last_message_at > cm.cleared_at)
  order by c.last_message_at desc
  limit 100;
$$;
revoke all on function public.list_conversations() from public, anon;
grant execute on function public.list_conversations() to authenticated;

-- ---------------------------------------------------------------------------
-- Per-user chat settings and "delete chat" (for me only)
-- ---------------------------------------------------------------------------
create or replace function public.set_conversation_prefs(
  p_cid uuid, p_muted boolean default null, p_archived boolean default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.conversation_members
     set muted = coalesce(p_muted, muted), archived = coalesce(p_archived, archived)
   where conversation_id = p_cid and user_id = auth.uid();
$$;

create or replace function public.clear_conversation(p_cid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.conversation_members
     set cleared_at = now(), archived = false, last_read_at = now()
   where conversation_id = p_cid and user_id = auth.uid();
$$;
revoke all on function public.set_conversation_prefs(uuid, boolean, boolean) from public, anon;
revoke all on function public.clear_conversation(uuid) from public, anon;
grant execute on function public.set_conversation_prefs(uuid, boolean, boolean) to authenticated;
grant execute on function public.clear_conversation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Group admin tools
-- ---------------------------------------------------------------------------
create or replace function public.set_member_role(p_cid uuid, p_username text, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_target uuid;
  v_uname text := lower(btrim(coalesce(p_username, '')));
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if p_role not in ('admin', 'member') then raise exception 'Invalid role'; end if;
  if not exists (select 1 from public.conversations where id = p_cid and kind = 'group')
     or not exists (select 1 from public.conversation_members
                    where conversation_id = p_cid and user_id = v_me and role = 'admin') then
    raise exception 'Only group admins can change roles';
  end if;
  select p.id into v_target
  from public.profiles p
  join public.conversation_members m on m.user_id = p.id and m.conversation_id = p_cid
  where p.username = v_uname;
  if v_target is null then raise exception 'That person is not in this group'; end if;
  if p_role = 'member' and not exists (
    select 1 from public.conversation_members
    where conversation_id = p_cid and role = 'admin' and user_id <> v_target
  ) then
    raise exception 'The group needs at least one admin';
  end if;
  update public.conversation_members set role = p_role
   where conversation_id = p_cid and user_id = v_target;
  insert into public.messages (conversation_id, sender_id, kind, body)
  values (p_cid, v_me, 'system',
          case when p_role = 'admin' then 'made @' || v_uname || ' an admin'
               else 'removed @' || v_uname || ' as admin' end);
end;
$$;

create or replace function public.update_group_settings(
  p_cid uuid, p_description text default null, p_admins_only boolean default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_desc text := left(btrim(coalesce(p_description, '')), 200);
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.conversations where id = p_cid and kind = 'group')
     or not exists (select 1 from public.conversation_members
                    where conversation_id = p_cid and user_id = v_me and role = 'admin') then
    raise exception 'Only group admins can change group settings';
  end if;
  if p_description is not null then
    update public.conversations set description = nullif(v_desc, '') where id = p_cid;
  end if;
  if p_admins_only is not null then
    update public.conversations set admins_only = p_admins_only where id = p_cid;
    insert into public.messages (conversation_id, sender_id, kind, body)
    values (p_cid, v_me, 'system',
            case when p_admins_only then 'restricted sending to admins'
                 else 'allowed everyone to send messages' end);
  end if;
end;
$$;
revoke all on function public.set_member_role(uuid, text, text) from public, anon;
revoke all on function public.update_group_settings(uuid, text, boolean) from public, anon;
grant execute on function public.set_member_role(uuid, text, text) to authenticated;
grant execute on function public.update_group_settings(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Shared post cards (only for posts the caller may see)
-- ---------------------------------------------------------------------------
create or replace function public.get_shared_posts(p_ids uuid[])
returns table (
  id uuid, user_id uuid, username text, full_name text, avatar_url text,
  caption text, thumb_path text, created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select pp.id, pp.user_id, pr.username, pr.full_name, pr.avatar_url, pp.caption, pp.thumb_path, pp.created_at
  from public.profile_posts pp
  join public.profiles pr on pr.id = pp.user_id
  where auth.uid() is not null
    and pp.id = any (p_ids[1:40])
    and public.profile_is_visible(pp.user_id);
$$;
revoke all on function public.get_shared_posts(uuid[]) from public, anon;
grant execute on function public.get_shared_posts(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Feed: posts of people I follow (and mine), newest first, 20 per page
-- ---------------------------------------------------------------------------
create or replace function public.get_feed(p_before timestamptz default null)
returns table (
  id uuid, user_id uuid, username text, full_name text, avatar_url text,
  caption text, image_path text, thumb_path text, created_at timestamptz,
  likes integer, liked boolean, comments integer
)
language sql
stable
security definer
set search_path = public
as $$
  select pp.id, pp.user_id, pr.username, pr.full_name, pr.avatar_url,
         pp.caption, pp.image_path, pp.thumb_path, pp.created_at,
         (select count(*)::int from public.profile_post_likes l where l.post_id = pp.id),
         exists (select 1 from public.profile_post_likes l where l.post_id = pp.id and l.user_id = auth.uid()),
         (select count(*)::int from public.profile_post_comments c where c.post_id = pp.id)
  from public.profile_posts pp
  join public.profiles pr on pr.id = pp.user_id
  where auth.uid() is not null
    and (pp.user_id = auth.uid()
         or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = pp.user_id))
    and public.profile_is_visible(pp.user_id)
    and (p_before is null or pp.created_at < p_before)
    and not exists (select 1 from public.user_blocks b
                    where (b.blocker_id = auth.uid() and b.blocked_id = pp.user_id)
                       or (b.blocker_id = pp.user_id and b.blocked_id = auth.uid()))
  order by pp.created_at desc
  limit 20;
$$;
revoke all on function public.get_feed(timestamptz) from public, anon;
grant execute on function public.get_feed(timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications now link straight to the post
-- ---------------------------------------------------------------------------
create or replace function public.trg_notify_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; owner uuid; ouser text;
begin
  select pp.user_id, p.username into owner, ouser
  from public.profile_posts pp join public.profiles p on p.id = pp.user_id where pp.id = new.post_id;
  select coalesce(full_name, username, 'Someone') into nm from public.profiles where id = new.user_id;
  perform public.notify_social(owner, new.user_id, 'like', 'New like on your post',
    nm || ' liked your post',
    case when ouser is null then '/profile' else '/u/' || ouser || '?post=' || new.post_id end, new.post_id);
  return new;
end;
$$;

create or replace function public.trg_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; owner uuid; ouser text;
begin
  select pp.user_id, p.username into owner, ouser
  from public.profile_posts pp join public.profiles p on p.id = pp.user_id where pp.id = new.post_id;
  select coalesce(full_name, username, 'Someone') into nm from public.profiles where id = new.user_id;
  perform public.notify_social(owner, new.user_id, 'comment', 'New comment on your post',
    nm || ': ' || left(new.body, 80),
    case when ouser is null then '/profile' else '/u/' || ouser || '?post=' || new.post_id end, new.post_id);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Data export: also include likes, comments, reactions, blocks and chat settings
-- ---------------------------------------------------------------------------
alter function public.export_my_data_unchecked() rename to export_my_data_core;
create function public.export_my_data_unchecked()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.export_my_data_core() || jsonb_build_object(
    'post_likes_given', (select coalesce(jsonb_agg(jsonb_build_object('post_id', l.post_id, 'created_at', l.created_at)), '[]'::jsonb)
                         from public.profile_post_likes l where l.user_id = auth.uid()),
    'post_comments', (select coalesce(jsonb_agg(jsonb_build_object('post_id', c.post_id, 'body', c.body, 'created_at', c.created_at)), '[]'::jsonb)
                      from public.profile_post_comments c where c.user_id = auth.uid()),
    'message_reactions', (select coalesce(jsonb_agg(jsonb_build_object('message_id', r.message_id, 'emoji', r.emoji, 'created_at', r.created_at)), '[]'::jsonb)
                          from public.message_reactions r where r.user_id = auth.uid()),
    'blocked_users', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'since', b.created_at)), '[]'::jsonb)
                      from public.user_blocks b left join public.profiles p on p.id = b.blocked_id where b.blocker_id = auth.uid()),
    'chat_settings', (select coalesce(jsonb_agg(jsonb_build_object('conversation_id', cm.conversation_id, 'muted', cm.muted, 'archived', cm.archived)), '[]'::jsonb)
                      from public.conversation_members cm where cm.user_id = auth.uid())
  );
$$;
revoke all on function public.export_my_data_core() from public, anon, authenticated;
revoke all on function public.export_my_data_unchecked() from public, anon, authenticated;
