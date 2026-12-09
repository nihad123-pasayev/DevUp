-- Profile & social, phase 1: follows, profile posts (photo posts), reports,
-- storage bucket and safe read functions for other users' profiles.
-- Existing profiles columns (username, bio, avatar_url, links, show_on_leaderboard) are reused.

-- ---------------------------------------------------------------------------
-- Helper: is another user's profile visible? (show_on_leaderboard = false hides it)
-- SECURITY DEFINER because profiles RLS only lets a user read their own row.
-- ---------------------------------------------------------------------------
create or replace function public.profile_is_visible(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_uid = auth.uid()
      or coalesce((select p.show_on_leaderboard from public.profiles p where p.id = p_uid), false);
$$;
revoke all on function public.profile_is_visible(uuid) from public, anon;
grant execute on function public.profile_is_visible(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- follows
-- ---------------------------------------------------------------------------
create table public.follows (
  follower_id  uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id);

alter table public.follows enable row level security;
create policy "mfa required" on public.follows
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read own follows" on public.follows
  for select to authenticated
  using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));
create policy "follow as me" on public.follows
  for insert to authenticated
  with check (follower_id = (select auth.uid()));
create policy "unfollow as me" on public.follows
  for delete to authenticated
  using (follower_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- profile_posts (photo posts shown on the profile; separate from Community posts)
-- ---------------------------------------------------------------------------
create table public.profile_posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  caption     text not null default '' check (char_length(caption) <= 500),
  image_path  text not null,
  thumb_path  text not null,
  created_at  timestamptz not null default now(),
  check (image_path like user_id::text || '/%' and thumb_path like user_id::text || '/%')
);
create index profile_posts_user_idx on public.profile_posts (user_id, created_at desc);

alter table public.profile_posts enable row level security;
create policy "mfa required" on public.profile_posts
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read visible profile posts" on public.profile_posts
  for select to authenticated
  using (public.profile_is_visible(user_id));
create policy "insert own profile posts" on public.profile_posts
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "delete own profile posts" on public.profile_posts
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Spam / storage guard: 5 posts per rolling day, 30 posts in total per user.
create or replace function public.trg_profile_posts_limits()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.profile_posts
        where user_id = new.user_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Daily post limit reached (5 posts per day)';
  end if;
  if (select count(*) from public.profile_posts where user_id = new.user_id) >= 30 then
    raise exception 'Post limit reached (30 posts). Delete an old post first';
  end if;
  return new;
end;
$$;
create trigger profile_posts_limits
  before insert on public.profile_posts
  for each row execute function public.trg_profile_posts_limits();

-- ---------------------------------------------------------------------------
-- profile_post_reports (read them in the Supabase dashboard; users can only add)
-- ---------------------------------------------------------------------------
create table public.profile_post_reports (
  post_id     uuid not null references public.profile_posts(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason      text not null check (char_length(reason) between 3 and 300),
  created_at  timestamptz not null default now(),
  primary key (post_id, reporter_id)
);

alter table public.profile_post_reports enable row level security;
create policy "mfa required" on public.profile_post_reports
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "report as me" on public.profile_post_reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()));
create policy "read own reports" on public.profile_post_reports
  for select to authenticated
  using (reporter_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage bucket for profile post images (public URLs, unguessable file names,
-- 1 MB per file, images only, each user writes only to their own folder).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-posts', 'profile-posts', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "profile posts upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "profile posts read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'profile-posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "profile posts delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-posts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- get_public_profile: everything the profile page needs, safe fields only.
-- Returns null when the username does not exist, {hidden:true} for private profiles.
-- ---------------------------------------------------------------------------
create or replace function public.get_public_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, ach_private
as $$
declare
  v_me uuid := auth.uid();
  p public.profiles%rowtype;
  v_xp int;
begin
  if v_me is null then raise exception 'Not signed in'; end if;

  select * into p from public.profiles where lower(username) = lower(btrim(p_username));
  if not found then return null; end if;
  if p.id <> v_me and not p.show_on_leaderboard then
    return jsonb_build_object('hidden', true);
  end if;

  select coalesce(sum(xp), 0)::int into v_xp from ach_private.xp_events where user_id = p.id;

  return jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'full_name', p.full_name,
    'bio', p.bio,
    'country', p.country,
    'avatar_url', p.avatar_url,
    'github_url', p.github_url,
    'linkedin_url', p.linkedin_url,
    'website_url', p.website_url,
    'fields', coalesce(to_jsonb(p.fields), '[]'::jsonb),
    'joined_at', p.created_at,
    'is_me', p.id = v_me,
    'is_following', exists (select 1 from public.follows f where f.follower_id = v_me and f.following_id = p.id),
    'follows_me',   exists (select 1 from public.follows f where f.follower_id = p.id and f.following_id = v_me),
    'followers', (select count(*) from public.follows f where f.following_id = p.id),
    'following', (select count(*) from public.follows f where f.follower_id = p.id),
    'posts', (select count(*) from public.profile_posts pp where pp.user_id = p.id),
    'stats', jsonb_build_object(
      'total_xp', v_xp,
      'level', v_xp / 500 + 1,
      'current_streak', coalesce((select s.current_streak from ach_private.user_streaks s where s.user_id = p.id), 0),
      'longest_streak', coalesce((select s.longest_streak from ach_private.user_streaks s where s.user_id = p.id), 0),
      'lessons_done',  (select count(*) from ach_private.xp_events e where e.user_id = p.id and e.source = 'lesson'),
      'quizzes_done',  (select count(*) from ach_private.xp_events e where e.user_id = p.id and e.source = 'quiz'),
      'projects_done', (select count(*) from ach_private.xp_events e where e.user_id = p.id and e.source in ('project', 'mini_project')),
      'exams_done',    (select count(*) from ach_private.xp_events e where e.user_id = p.id and e.source = 'exam')
    ),
    'certificates', coalesce((
      select jsonb_agg(jsonb_build_object('title', r.title, 'field', r.field, 'issued_at', c.issued_at, 'code', c.code)
                       order by c.issued_at desc)
      from public.certificates c join public.roadmaps r on r.id = c.roadmap_id
      where c.user_id = p.id and c.revoked_at is null
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.get_public_profile(text) from public, anon;
grant execute on function public.get_public_profile(text) to authenticated;

-- ---------------------------------------------------------------------------
-- search_profiles: find people by username prefix or name (visible profiles only)
-- ---------------------------------------------------------------------------
create or replace function public.search_profiles(p_q text)
returns table (username text, full_name text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  with q as (
    select btrim(coalesce(p_q, '')) as raw,
           replace(replace(replace(btrim(coalesce(p_q, '')), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') as esc
  )
  select p.username, p.full_name, p.avatar_url
  from public.profiles p, q
  where auth.uid() is not null
    and char_length(q.raw) >= 2
    and p.username is not null
    and p.show_on_leaderboard
    and p.id <> auth.uid()
    and (p.username ilike q.esc || '%' or p.full_name ilike '%' || q.esc || '%')
  order by (lower(p.username) = lower(q.raw)) desc, p.username
  limit 10;
$$;
revoke all on function public.search_profiles(text) from public, anon;
grant execute on function public.search_profiles(text) to authenticated;

-- ---------------------------------------------------------------------------
-- get_follow_list: followers or following of a visible profile (max 50)
-- ---------------------------------------------------------------------------
create or replace function public.get_follow_list(p_username text, p_kind text)
returns table (username text, full_name text, avatar_url text, is_following boolean)
language sql
stable
security definer
set search_path = public
as $$
  with target as (
    select p.id from public.profiles p
    where lower(p.username) = lower(btrim(p_username))
      and (p.id = auth.uid() or p.show_on_leaderboard)
  ), edges as (
    select case when p_kind = 'followers' then f.follower_id else f.following_id end as uid, f.created_at
    from public.follows f, target t
    where (p_kind = 'followers' and f.following_id = t.id)
       or (p_kind = 'following' and f.follower_id = t.id)
  )
  select p.username, p.full_name, p.avatar_url,
         exists (select 1 from public.follows f2 where f2.follower_id = auth.uid() and f2.following_id = p.id)
  from edges e
  join public.profiles p on p.id = e.uid
  where auth.uid() is not null and p.username is not null and (p.show_on_leaderboard or p.id = auth.uid())
  order by e.created_at desc
  limit 50;
$$;
revoke all on function public.get_follow_list(text, text) from public, anon;
grant execute on function public.get_follow_list(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Data export now includes the new tables
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data_unchecked()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'exported_at', now(),
    'account', jsonb_build_object('id', auth.uid(), 'email', (select email from auth.users where id = auth.uid())),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'progress', (select coalesce(jsonb_agg(jsonb_build_object('lesson', l.title, 'code', l.code, 'status', up.status, 'completed_at', up.completed_at)), '[]'::jsonb)
                 from public.user_progress up join public.lessons l on l.id = up.lesson_id where up.user_id = auth.uid()),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) - 'user_id'), '[]'::jsonb) from public.notes n where n.user_id = auth.uid()),
    'collections', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id'), '[]'::jsonb) from public.collections c where c.user_id = auth.uid()),
    'saved_items', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from public.saved_items s where s.user_id = auth.uid()),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) - 'user_id'), '[]'::jsonb) from public.posts p where p.user_id = auth.uid()),
    'answers', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id'), '[]'::jsonb) from public.answers a where a.user_id = auth.uid()),
    'certificates', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id'), '[]'::jsonb) from public.certificates c where c.user_id = auth.uid()),
    'project_submissions', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from public.project_submissions s where s.user_id = auth.uid()),
    'quiz_attempts', (select coalesce(jsonb_agg(to_jsonb(q) - 'user_id'), '[]'::jsonb) from public.quiz_attempts q where q.user_id = auth.uid()),
    'profile_posts', (select coalesce(jsonb_agg(to_jsonb(pp) - 'user_id'), '[]'::jsonb) from public.profile_posts pp where pp.user_id = auth.uid()),
    'following', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'since', f.created_at)), '[]'::jsonb)
                  from public.follows f join public.profiles p on p.id = f.following_id where f.follower_id = auth.uid()),
    'followers_count', (select count(*) from public.follows f where f.following_id = auth.uid())
  );
$$;
