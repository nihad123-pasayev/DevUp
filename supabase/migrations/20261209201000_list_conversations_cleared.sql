-- Deleted (cleared) chats stay in the list result so a chat that was just re-opened
-- can be shown; the client hides conversations without any visible message.
create or replace function public.list_conversations()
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
  order by c.last_message_at desc
  limit 100;
$$;
