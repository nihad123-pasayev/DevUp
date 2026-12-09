-- Fix: the foreign key's ON DELETE SET NULL (reply_to) runs an UPDATE that the
-- edit guard rejected. reply_to may now be cleared, but never set to something else.
create or replace function public.trg_messages_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if (new.conversation_id, new.sender_id, new.kind, new.attachment_path, new.attachment_name,
      new.attachment_type, new.attachment_size, new.created_at)
     is distinct from
     (old.conversation_id, old.sender_id, old.kind, old.attachment_path, old.attachment_name,
      old.attachment_type, old.attachment_size, old.created_at) then
    raise exception 'Only the text of a message can be edited.';
  end if;
  if new.reply_to is distinct from old.reply_to and new.reply_to is not null then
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

-- Trigger functions must not be callable through the API.
revoke all on function public.trg_messages_before_insert() from public, anon, authenticated;
revoke all on function public.trg_messages_after_insert() from public, anon, authenticated;
