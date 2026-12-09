-- One pinned message per conversation
alter table public.conversations
  add column if not exists pinned_message_id uuid references public.messages(id) on delete set null;

create or replace function public.pin_message(p_cid uuid, p_mid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_me uuid := auth.uid(); v_kind text; v_admins_only boolean; v_role text;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  select c.kind, c.admins_only, m.role into v_kind, v_admins_only, v_role
  from public.conversations c
  join public.conversation_members m on m.conversation_id = c.id and m.user_id = v_me
  where c.id = p_cid;
  if v_kind is null then raise exception 'Not a member of this chat'; end if;
  if v_kind = 'group' and coalesce(v_admins_only, false) and v_role <> 'admin' then
    raise exception 'Only admins can pin messages in this group';
  end if;
  if p_mid is not null and not exists (
    select 1 from public.messages x where x.id = p_mid and x.conversation_id = p_cid and x.kind = 'user'
  ) then
    raise exception 'Message not found';
  end if;
  update public.conversations set pinned_message_id = p_mid where id = p_cid;
end;
$$;
revoke all on function public.pin_message(uuid, uuid) from public, anon;
grant execute on function public.pin_message(uuid, uuid) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null; end $$;
