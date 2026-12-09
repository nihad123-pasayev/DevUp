-- My comments, blocked users, and @mention notifications in comments
create or replace function public.get_my_comments(p_before timestamptz default null)
returns table (
  id uuid, post_id uuid, body text, created_at timestamptz,
  owner_username text, owner_name text, thumb_path text
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.post_id, c.body, c.created_at, pr.username, pr.full_name, pp.thumb_path
  from public.profile_post_comments c
  join public.profile_posts pp on pp.id = c.post_id
  join public.profiles pr on pr.id = pp.user_id
  where auth.uid() is not null
    and c.user_id = auth.uid()
    and (p_before is null or c.created_at < p_before)
    and public.profile_is_visible(pp.user_id)
    and not exists (select 1 from public.user_blocks b
                    where (b.blocker_id = auth.uid() and b.blocked_id = pp.user_id)
                       or (b.blocker_id = pp.user_id and b.blocked_id = auth.uid()))
  order by c.created_at desc
  limit 20;
$$;
revoke all on function public.get_my_comments(timestamptz) from public, anon;
grant execute on function public.get_my_comments(timestamptz) to authenticated;

create or replace function public.get_blocked_users()
returns table (id uuid, username text, full_name text, avatar_url text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url, b.created_at
  from public.user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where auth.uid() is not null and b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;
revoke all on function public.get_blocked_users() from public, anon;
grant execute on function public.get_blocked_users() to authenticated;

create or replace function public.trg_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare nm text; owner uuid; ouser text; link text; mu text; mid uuid; n int := 0;
begin
  select pp.user_id, p.username into owner, ouser
  from public.profile_posts pp join public.profiles p on p.id = pp.user_id where pp.id = new.post_id;
  select coalesce(full_name, username, 'Someone') into nm from public.profiles where id = new.user_id;
  link := case when ouser is null then '/profile' else '/u/' || ouser || '?post=' || new.post_id end;
  perform public.notify_social(owner, new.user_id, 'comment', 'New comment on your post',
    nm || ': ' || left(new.body, 80), link, new.post_id);
  -- @mentions (max 5 per comment; the post owner already got the comment notification)
  for mu in
    select distinct lower(m[1]) from regexp_matches(new.body, '@([A-Za-z0-9_]{3,30})', 'g') as m limit 5
  loop
    select id into mid from public.profiles where username = mu;
    if mid is not null and mid is distinct from owner then
      perform public.notify_social(mid, new.user_id, 'mention', 'You were mentioned',
        nm || ' mentioned you in a comment', link, new.post_id);
    end if;
  end loop;
  return new;
end;
$$;
