-- Simulator mail: manager tasks (AI generated into sim_task_bank) and the learner's mailbox.
create table if not exists public.sim_task_bank (
  id uuid primary key default gen_random_uuid(),
  field text not null,
  difficulty smallint not null check (difficulty between 1 and 3),
  category text not null check (category in ('bug', 'feature', 'incident')),
  title text not null,
  sender_name text not null,
  sender_role text not null,
  subject text not null,
  body text not null,
  step jsonb not null check (jsonb_typeof(step) = 'object'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.sim_mails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  folder text not null default 'inbox' check (folder in ('inbox', 'sent', 'trash')),
  came_from text not null default 'inbox',
  kind text not null check (kind in ('welcome', 'task', 'solved', 'note')),
  from_name text not null,
  from_email text not null,
  to_email text not null,
  subject text not null,
  body text not null,
  task_id uuid references public.sim_task_bank(id) on delete set null,
  field text,
  is_read boolean not null default false,
  starred boolean not null default false,
  due_at timestamptz,
  solved_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists sim_mails_user_idx on public.sim_mails (user_id, created_at desc);
create unique index if not exists sim_mails_task_once on public.sim_mails (user_id, task_id) where kind = 'task';
-- No policies: both tables are reachable only through the functions below (and the service role).
alter table public.sim_task_bank enable row level security;
alter table public.sim_mails enable row level security;
revoke all on public.sim_task_bank, public.sim_mails from anon, authenticated;

create or replace function public.sim_address(p_name text, p_company text)
returns text language sql immutable set search_path = public as $$
  select coalesce(nullif(regexp_replace(lower(split_part(btrim(p_name), ' ', 1)), '[^a-z0-9]', '', 'g'), ''), 'me')
      || '@' || coalesce(nullif(regexp_replace(lower(p_company), '[^a-z0-9]', '', 'g'), ''), 'company') || '.com';
$$;

create or replace function public.sim_my_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1))
    from auth.users where id = auth.uid();
$$;

-- Sends the welcome mail once and the next task when it is time.
-- Next task: one minute after everything is solved, or every 2 days while fewer than 3 are open.
create or replace function public.sim_deliver()
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.simulator_profiles; t public.sim_task_bank;
  v_name text; v_me text; v_open int; v_done int; v_last timestamptz; v_solved timestamptz;
begin
  select * into p from public.simulator_profiles where user_id = auth.uid() for update;
  if p.user_id is null then raise exception 'no simulator'; end if;
  v_name := public.sim_my_name();
  v_me := public.sim_address(v_name, p.company_name);

  if not exists (select 1 from public.sim_mails where user_id = p.user_id and kind = 'welcome') then
    insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
    values (p.user_id, 'welcome', 'HR Team', public.sim_address('hr', p.company_name), v_me,
      'Welcome to ' || p.company_name,
      'Hi ' || split_part(v_name, ' ', 1) || E',\n\nWelcome to ' || p.company_name || '! Your computer is ready and you are joining the team to work in '
      || p.field || E'.\n\nYour manager will send your tasks to this inbox. Open a task in the Code Editor and run the check. When every check passes, the task is reported as solved automatically.\n\nGood luck,\nHR Team');
  end if;

  select count(*) filter (where solved_at is null and field = p.field), count(*) filter (where solved_at is not null),
         max(created_at) filter (where field = p.field), max(solved_at)
    into v_open, v_done, v_last, v_solved
    from public.sim_mails where user_id = p.user_id and kind = 'task';

  if not ((v_open = 0 and (v_solved is null or v_last is null or v_solved < now() - interval '1 minute'))
          or (v_open < 3 and v_last < now() - interval '2 days')) then
    return;
  end if;

  select * into t from public.sim_task_bank b
   where b.active and b.field = p.field
     and not exists (select 1 from public.sim_mails m where m.user_id = p.user_id and m.task_id = b.id)
   order by abs(b.difficulty - least(3, 1 + v_done / 3)), random()
   limit 1;
  if t.id is null then return; end if;

  insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body, task_id, field, due_at)
  values (p.user_id, 'task', t.sender_name, public.sim_address(t.sender_name, p.company_name), v_me,
    replace(replace(t.subject, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
    replace(replace(t.body, '{company}', p.company_name), '{name}', split_part(v_name, ' ', 1)),
    t.id, p.field, now() + interval '3 days');
end $$;

create or replace function public.sim_mailbox()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.sim_deliver();
  return coalesce((
    select jsonb_agg(to_jsonb(m) - 'user_id' - 'came_from' || jsonb_build_object('task',
             case when b.id is null or m.kind <> 'task' then null else jsonb_build_object(
               'title', b.title, 'category', b.category, 'difficulty', b.difficulty, 'role', b.sender_role,
               'step', b.step - 'solution') end)
           order by m.created_at desc)
      from public.sim_mails m left join public.sim_task_bank b on b.id = m.task_id
     where m.user_id = auth.uid()), '[]'::jsonb);
end $$;

create or replace function public.sim_mail_action(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_action = 'read' then
    update public.sim_mails set is_read = true where id = p_id and user_id = auth.uid();
  elsif p_action = 'unread' then
    update public.sim_mails set is_read = false where id = p_id and user_id = auth.uid();
  elsif p_action = 'star' then
    update public.sim_mails set starred = not starred where id = p_id and user_id = auth.uid();
  elsif p_action = 'trash' then
    update public.sim_mails set came_from = folder, folder = 'trash' where id = p_id and user_id = auth.uid() and folder <> 'trash';
  elsif p_action = 'restore' then
    update public.sim_mails set folder = came_from where id = p_id and user_id = auth.uid() and folder = 'trash';
  elsif p_action = 'delete' then
    -- task and welcome mails stay in the database so they are never sent twice
    delete from public.sim_mails where id = p_id and user_id = auth.uid() and folder = 'trash' and kind in ('solved', 'note');
  end if;
end $$;

create or replace function public.sim_send(p_to text, p_subject text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.simulator_profiles; v_me text; v_who text;
begin
  select * into p from public.simulator_profiles where user_id = auth.uid();
  if p.user_id is null then raise exception 'no simulator'; end if;
  if p_to !~ '^[^@ ]+@[^@ ]+\.[a-z]+$' then raise exception 'Enter a valid address'; end if;
  if char_length(btrim(p_body)) = 0 or char_length(p_body) > 4000 or char_length(p_subject) > 200 then raise exception 'Write a message (up to 4000 characters)'; end if;
  if (select count(*) from public.sim_mails where user_id = p.user_id and kind = 'note' and created_at > now() - interval '1 day') >= 60 then
    raise exception 'Daily mail limit reached';
  end if;
  v_me := public.sim_address(public.sim_my_name(), p.company_name);
  insert into public.sim_mails (user_id, folder, kind, from_name, from_email, to_email, subject, body, is_read)
  values (p.user_id, 'sent', 'note', public.sim_my_name(), v_me, p_to, coalesce(nullif(btrim(p_subject), ''), '(no subject)'), p_body, true);
  select from_name into v_who from public.sim_mails where user_id = p.user_id and from_email = p_to limit 1;
  if v_who is not null then
    insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
    values (p.user_id, 'note', v_who, p_to, v_me, 'Re: ' || regexp_replace(coalesce(nullif(btrim(p_subject), ''), '(no subject)'), '^(Re: )+', ''),
      E'Thanks, I got your message. If it is about an open task, open it in the Code Editor and run the check when you are ready.\n\n' || v_who);
  end if;
end $$;

create or replace function public.sim_complete(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.sim_mails;
begin
  update public.sim_mails set solved_at = now() where id = p_id and user_id = auth.uid() and kind = 'task' and solved_at is null
  returning * into m;
  if m.id is null then return; end if;
  insert into public.sim_mails (user_id, folder, kind, from_name, from_email, to_email, subject, body, is_read)
  values (m.user_id, 'sent', 'solved', public.sim_my_name(), m.to_email, m.from_email, 'Solved: ' || m.subject,
    E'Hi,\n\nI have finished this task. All checks passed.\n\n' || public.sim_my_name(), true);
  insert into public.sim_mails (user_id, kind, from_name, from_email, to_email, subject, body)
  values (m.user_id, 'solved', m.from_name, m.from_email, m.to_email, 'Re: ' || m.subject,
    E'Great work! The task is solved and all checks passed' || case when now() <= m.due_at then ', on time.' else '.' end
    || E'\n\nI will send you the next one soon.\n\n' || m.from_name);
end $$;

revoke all on function public.sim_address(text, text), public.sim_my_name(), public.sim_deliver(), public.sim_mailbox(),
  public.sim_mail_action(uuid, text), public.sim_send(text, text, text), public.sim_complete(uuid) from public, anon, authenticated;
grant execute on function public.sim_mailbox(), public.sim_mail_action(uuid, text), public.sim_send(text, text, text),
  public.sim_complete(uuid) to authenticated;
