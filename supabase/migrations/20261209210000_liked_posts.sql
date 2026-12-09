-- Posts the signed-in user has liked, newest like first (for Profile > Settings > Liked)
create or replace function public.get_liked_posts(p_before timestamptz default null)
returns table (
  id uuid, user_id uuid, username text, full_name text,
  caption text, thumb_path text, liked_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select pp.id, pp.user_id, pr.username, pr.full_name,
         pp.caption, pp.thumb_path, l.created_at
  from public.profile_post_likes l
  join public.profile_posts pp on pp.id = l.post_id
  join public.profiles pr on pr.id = pp.user_id
  where auth.uid() is not null
    and l.user_id = auth.uid()
    and (p_before is null or l.created_at < p_before)
    and public.profile_is_visible(pp.user_id)
    and not exists (select 1 from public.user_blocks b
                    where (b.blocker_id = auth.uid() and b.blocked_id = pp.user_id)
                       or (b.blocker_id = pp.user_id and b.blocked_id = auth.uid()))
  order by l.created_at desc
  limit 24;
$$;
revoke all on function public.get_liked_posts(timestamptz) from public, anon;
grant execute on function public.get_liked_posts(timestamptz) to authenticated;
