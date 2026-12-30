-- author_name of posts and answers is set by the database, not trusted from the browser
create or replace function public.set_author_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.author_name is distinct from old.author_name then
      new.author_name := old.author_name;
    end if;
    return new;
  end if;
  select coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(coalesce(u.email, ''), '@', 1))
    into new.author_name from auth.users u where u.id = auth.uid();
  return new;
end $$;
revoke execute on function public.set_author_name() from public, anon, authenticated;
create or replace trigger posts_set_author_name before insert or update on public.posts
  for each row execute function public.set_author_name();
create or replace trigger answers_set_author_name before insert or update on public.answers
  for each row execute function public.set_author_name();
