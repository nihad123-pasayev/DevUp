-- Up to 3 pinned messages per conversation (replaces the single pinned_message_id)
create table public.conversation_pins (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  pinned_by uuid references auth.users(id) on delete set null,
  pinned_at timestamptz not null default now(),
  primary key (conversation_id, message_id)
);
create index conversation_pins_conv_idx on public.conversation_pins (conversation_id, pinned_at);

alter table public.conversation_pins enable row level security;
create policy "mfa required" on public.conversation_pins
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "members read pins" on public.conversation_pins
  for select to authenticated using (public.is_conversation_member(conversation_id));

insert into public.conversation_pins (conversation_id, message_id)
select id, pinned_message_id from public.conversations where pinned_message_id is not null
on conflict do nothing;

drop function if exists public.pin_message(uuid, uuid);
alter table public.conversations drop column if exists pinned_message_id;

create or replace function public.set_message_pin(p_cid uuid, p_mid uuid, p_pin boolean)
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
  if not p_pin then
    delete from public.conversation_pins where conversation_id = p_cid and message_id = p_mid;
    return;
  end if;
  if not exists (select 1 from public.messages x where x.id = p_mid and x.conversation_id = p_cid and x.kind = 'user') then
    raise exception 'Message not found';
  end if;
  perform 1 from public.conversations where id = p_cid for update;  -- serialise concurrent pins
  if exists (select 1 from public.conversation_pins where conversation_id = p_cid and message_id = p_mid) then return; end if;
  if (select count(*) from public.conversation_pins where conversation_id = p_cid) >= 3 then
    raise exception 'You can pin up to 3 messages';
  end if;
  insert into public.conversation_pins (conversation_id, message_id, pinned_by) values (p_cid, p_mid, v_me);
end;
$$;
revoke all on function public.set_message_pin(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_message_pin(uuid, uuid, boolean) to authenticated;

alter table public.conversation_pins replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.conversation_pins;
exception when duplicate_object then null; end $$;
