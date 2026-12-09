-- Chat extras: replies, edit own messages, reactions, "show online" setting,
-- and in-app notifications for follows / likes / comments.

-- ---------------------------------------------------------------------------
-- messages: reply_to + edited_at
-- ---------------------------------------------------------------------------
alter table public.messages
  add column reply_to  uuid,
  add column edited_at timestamptz;

alter table public.messages add constraint messages_id_conv_key unique (id, conversation_id);
alter table public.messages
  add constraint messages_reply_fk
  foreign key (reply_to, conversation_id)
  references public.messages (id, conversation_id)
  on delete set null (reply_to);
create index messages_reply_idx on public.messages (reply_to) where reply_to is not null;

-- Edit own text messages (48 hours). Only the body may change.
create policy "edit own messages" on public.messages
  for update to authenticated
  using (sender_id = (select auth.uid()) and kind = 'user')
  with check (sender_id = (select auth.uid()) and kind = 'user');

create or replace function public.trg_messages_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if (new.conversation_id, new.sender_id, new.kind, new.attachment_path, new.attachment_name,
      new.attachment_type, new.attachment_size, new.created_at, new.reply_to)
     is distinct from
     (old.conversation_id, old.sender_id, old.kind, old.attachment_path, old.attachment_name,
      old.attachment_type, old.attachment_size, old.created_at, old.reply_to) then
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
  if new.body = '' and old.attachment_path is null then
    raise exception 'A message cannot be empty.';
  end if;
  new.edited_at := now();
  return new;
end;
$$;
create trigger messages_before_update
  before update on public.messages
  for each row execute function public.trg_messages_before_update();
revoke all on function public.trg_messages_before_update() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- message_reactions (one reaction per user per message, fixed emoji set)
-- ---------------------------------------------------------------------------
create table public.message_reactions (
  message_id      uuid not null,
  conversation_id uuid not null,
  user_id         uuid not null references auth.users(id) on delete cascade,
  emoji           text not null check (emoji in (
    E'\U0001F44D', E'❤️', E'\U0001F602', E'\U0001F62E', E'\U0001F622', E'\U0001F64F')),
  created_at      timestamptz not null default now(),
  primary key (message_id, user_id),
  foreign key (message_id, conversation_id)
    references public.messages (id, conversation_id) on delete cascade
);
create index message_reactions_conv_idx on public.message_reactions (conversation_id);
create index message_reactions_user_idx on public.message_reactions (user_id);

alter table public.message_reactions enable row level security;
create policy "mfa required" on public.message_reactions
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "members read reactions" on public.message_reactions
  for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy "react as me" on public.message_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_conversation_member(conversation_id));
create policy "change my reaction" on public.message_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_conversation_member(conversation_id));
create policy "remove my reaction" on public.message_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.trg_reactions_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.message_reactions
        where user_id = new.user_id and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'You are doing that too fast. Wait a moment.';
  end if;
  if exists (
    select 1
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id and m.user_id <> new.user_id
    join public.user_blocks b on (b.blocker_id = m.user_id and b.blocked_id = new.user_id)
                              or (b.blocker_id = new.user_id and b.blocked_id = m.user_id)
    where c.id = new.conversation_id and c.kind = 'direct'
  ) then
    raise exception 'You cannot react in this chat.';
  end if;
  return new;
end;
$$;
create trigger message_reactions_before_write
  before insert or update on public.message_reactions
  for each row execute function public.trg_reactions_before_write();
revoke all on function public.trg_reactions_before_write() from public, anon, authenticated;

alter publication supabase_realtime add table public.message_reactions;

-- ---------------------------------------------------------------------------
-- profiles.show_online
-- ---------------------------------------------------------------------------
alter table public.profiles add column show_online boolean not null default true;

-- ---------------------------------------------------------------------------
-- Notifications for follows, likes and comments ("social" type)
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array['reply','lesson','reminder','update','social']));

create or replace function public.notify_social(
  p_target uuid, p_actor uuid, p_kind text, p_title text, p_body text, p_link text, p_post uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare prefs jsonb;
begin
  if p_target is null or p_target = p_actor then return; end if;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = p_target and b.blocked_id = p_actor)
                or (b.blocker_id = p_actor and b.blocked_id = p_target)) then
    return;
  end if;
  select notification_prefs into prefs from public.profiles where id = p_target;
  if coalesce((prefs->>'social')::boolean, true) = false then return; end if;
  -- do not repeat the same like / follow notification within a day
  if p_kind <> 'comment' and exists (
    select 1 from public.notifications n
    where n.user_id = p_target and n.type = 'social'
      and n.data->>'actor' = p_actor::text and n.data->>'kind' = p_kind
      and coalesce(n.data->>'post_id', '') = coalesce(p_post::text, '')
      and n.created_at > now() - interval '1 day'
  ) then
    return;
  end if;
  insert into public.notifications (user_id, type, title, body, data)
  values (p_target, 'social', p_title, p_body,
          jsonb_build_object('actor', p_actor, 'kind', p_kind, 'post_id', p_post, 'link', p_link));
exception when others then
  return;
end;
$$;
revoke all on function public.notify_social(uuid, uuid, text, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.trg_notify_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; un text;
begin
  select coalesce(full_name, username, 'Someone'), username into nm, un from public.profiles where id = new.follower_id;
  perform public.notify_social(new.following_id, new.follower_id, 'follow', 'New follower',
    nm || ' started following you', case when un is null then '/profile' else '/u/' || un end, null);
  return new;
end;
$$;
create trigger follows_notify after insert on public.follows
  for each row execute function public.trg_notify_follow();

create or replace function public.trg_notify_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; owner uuid;
begin
  select user_id into owner from public.profile_posts where id = new.post_id;
  select coalesce(full_name, username, 'Someone') into nm from public.profiles where id = new.user_id;
  perform public.notify_social(owner, new.user_id, 'like', 'New like on your post',
    nm || ' liked your post', '/profile', new.post_id);
  return new;
end;
$$;
create trigger profile_post_likes_notify after insert on public.profile_post_likes
  for each row execute function public.trg_notify_like();

create or replace function public.trg_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; owner uuid;
begin
  select user_id into owner from public.profile_posts where id = new.post_id;
  select coalesce(full_name, username, 'Someone') into nm from public.profiles where id = new.user_id;
  perform public.notify_social(owner, new.user_id, 'comment', 'New comment on your post',
    nm || ': ' || left(new.body, 80), '/profile', new.post_id);
  return new;
end;
$$;
create trigger profile_post_comments_notify after insert on public.profile_post_comments
  for each row execute function public.trg_notify_comment();

revoke all on function public.trg_notify_follow() from public, anon, authenticated;
revoke all on function public.trg_notify_like() from public, anon, authenticated;
revoke all on function public.trg_notify_comment() from public, anon, authenticated;
