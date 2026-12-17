-- "Mark as done" in the admin Inbox tells the sender, once per item.
create or replace function public.admin_set_status(p_kind text, p_ref text, p_status text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  item record;
begin
  perform admin_guard();
  insert into admin_report_state (kind, ref, status) values (p_kind, p_ref, p_status)
  on conflict (kind, ref) do update set status = excluded.status, updated_at = now();
  if p_kind = 'lesson' and p_status = 'done' then
    update lesson_reports set status = 'fixed' where id::text = p_ref;
  end if;
  if p_status = 'done' then
    select i.user_id, i.body into item from admin_inbox_items i where i.kind = p_kind and i.ref = p_ref limit 1;
    -- a thumbs down without a comment is not a message, so it gets no answer
    if item.user_id is not null and not (p_kind = 'vote' and btrim(coalesce(item.body, '')) = '')
       and not exists (select 1 from notifications n where n.user_id = item.user_id and n.data ->> 'inbox' = p_kind || ':' || p_ref) then
      insert into notifications (user_id, type, title, body, data)
      values (
        item.user_id,
        'update',
        case
          when p_kind = 'feedback' then 'We read your feedback'
          when p_kind in ('lesson', 'vote') then 'Your lesson note was reviewed'
          when p_kind = 'resource' then 'Your suggestion was reviewed'
          else 'Your report was reviewed'
        end,
        case
          when p_kind in ('message', 'post', 'comment') then 'Thank you for helping keep DevUp safe. Our team has checked your report.'
          else 'Thank you! The DevUp team has looked at it.'
        end,
        jsonb_build_object('inbox', p_kind || ':' || p_ref, 'link', '/help')
      );
    end if;
  end if;
  perform admin_log('report_status', jsonb_build_object('kind', p_kind, 'ref', p_ref, 'status', p_status));
end $$;
