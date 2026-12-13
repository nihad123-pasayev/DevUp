-- The 30 minutes of an urgent task start when its mail is opened, not when it arrives.
create function ach_private.sim_urgent_starts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'task' and new.urgent and new.due_at is null then
    if new.solved_at is not null then new.due_at := new.solved_at;
    elsif new.is_read then new.due_at := ach_private.add_work(new.user_id, now(), interval '30 minutes');
    end if;
  end if;
  return new;
end;
$$;
create trigger sim_urgent_starts before update of is_read, solved_at on public.sim_mails
  for each row execute function ach_private.sim_urgent_starts();

do $mig$
declare src text; new text;
begin
  src := pg_get_functiondef('public.sim_deliver'::regproc);
  new := replace(src, 'now() + interval ''30 minutes'', true)', 'null, true)');
  new := replace(new, 'This is urgent. You have 30 minutes.', 'This is urgent. You have 30 minutes from the moment you open this message.');
  -- only one unopened incident at a time
  new := replace(new, 'if p.incident_at <= now() and', 'if p.incident_at <= now() and not exists (select 1 from public.sim_mails where user_id = p.user_id and urgent and due_at is null and solved_at is null and skipped_at is null) and');
  if position('null, true)' in new) = 0 or position('moment you open' in new) = 0 or position('due_at is null' in new) = 0 then
    raise exception 'sim_deliver: pattern not found';
  end if;
  execute new;
end
$mig$;
