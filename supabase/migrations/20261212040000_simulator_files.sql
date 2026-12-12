-- Deadlines of at least two days (Easy 48 h, Medium 72 h, Hard 96 h) and files on the simulator computer.
do $do$
begin
  execute replace(pg_get_functiondef('public.sim_deliver()'::regprocedure),
    't.difficulty * interval ''24 hours''', '(t.difficulty + 1) * interval ''24 hours''');
end $do$;

update public.sim_mails m set due_at = m.created_at + (b.difficulty + 1) * interval '24 hours'
  from public.sim_task_bank b
 where b.id = m.task_id and m.kind = 'task' and m.solved_at is null and not m.urgent;

create table if not exists public.sim_files (
  user_id uuid not null references auth.users(id) on delete cascade,
  path text not null check (char_length(path) between 1 and 200),
  content text not null default '' check (char_length(content) <= 100000),
  trashed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);
alter table public.sim_files enable row level security;
revoke all on public.sim_files from anon, authenticated;

create or replace function public.sim_fs_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'content', content, 'trashed', trashed, 'at', updated_at) order by path), '[]'::jsonb)
    from public.sim_files where user_id = auth.uid();
$$;

-- A path ending in "/" is an empty folder. p_new = true refuses to overwrite.
create or replace function public.sim_fs_save(p_path text, p_content text, p_new boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_path !~ '^(Desktop|Documents|Downloads)/' or p_path ~ '(^|/)\.\.?(/|$)' or p_path ~ '//' then raise exception 'Invalid name'; end if;
  if exists (select 1 from public.sim_files where user_id = auth.uid() and path = p_path) then
    if p_new then raise exception 'A file with this name already exists (check the Recycle Bin).'; end if;
    update public.sim_files set content = p_content, updated_at = now() where user_id = auth.uid() and path = p_path;
  else
    if (select count(*) from public.sim_files where user_id = auth.uid()) >= 200 then raise exception 'The disk is full (200 files).'; end if;
    insert into public.sim_files (user_id, path, content) values (auth.uid(), p_path, p_content);
  end if;
end $$;

-- action: trash, restore, delete (forever). A folder path ("x/") applies to everything inside.
create or replace function public.sim_fs_action(p_path text, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare v_match text[];
begin
  select array_agg(path) into v_match from public.sim_files
   where user_id = auth.uid() and (path = p_path or (right(p_path, 1) = '/' and left(path, char_length(p_path)) = p_path));
  if p_action = 'trash' then
    update public.sim_files set trashed = true, updated_at = now() where user_id = auth.uid() and path = any(v_match);
  elsif p_action = 'restore' then
    update public.sim_files set trashed = false, updated_at = now() where user_id = auth.uid() and path = any(v_match);
  elsif p_action = 'delete' then
    delete from public.sim_files where user_id = auth.uid() and path = any(v_match) and trashed;
  end if;
end $$;

revoke all on function public.sim_fs_list(), public.sim_fs_save(text, text, boolean), public.sim_fs_action(text, text) from public, anon, authenticated;
grant execute on function public.sim_fs_list(), public.sim_fs_save(text, text, boolean), public.sim_fs_action(text, text) to authenticated;
