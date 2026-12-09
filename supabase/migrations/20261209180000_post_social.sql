-- Likes and comments on profile posts.

-- ---------------------------------------------------------------------------
-- post_likes
-- ---------------------------------------------------------------------------
create table public.profile_post_likes (
  post_id    uuid not null references public.profile_posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index profile_post_likes_user_idx on public.profile_post_likes (user_id, created_at desc);

alter table public.profile_post_likes enable row level security;
create policy "mfa required" on public.profile_post_likes
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read likes of visible posts" on public.profile_post_likes
  for select to authenticated
  using (exists (select 1 from public.profile_posts pp where pp.id = post_id));
create policy "like as me" on public.profile_post_likes
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.profile_posts pp where pp.id = post_id));
create policy "unlike as me" on public.profile_post_likes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- post_comments
-- ---------------------------------------------------------------------------
create table public.profile_post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.profile_posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index profile_post_comments_post_idx on public.profile_post_comments (post_id, created_at desc);
create index profile_post_comments_user_idx on public.profile_post_comments (user_id, created_at desc);

alter table public.profile_post_comments enable row level security;
create policy "mfa required" on public.profile_post_comments
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "read comments of visible posts" on public.profile_post_comments
  for select to authenticated
  using (exists (select 1 from public.profile_posts pp where pp.id = post_id));
create policy "comment as me" on public.profile_post_comments
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.profile_posts pp where pp.id = post_id));
create policy "delete own or on my post" on public.profile_post_comments
  for delete to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.profile_posts pp
                    where pp.id = post_id and pp.user_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- Guards: blocks, rate limits, comment cap per post
-- ---------------------------------------------------------------------------
create or replace function public.trg_post_likes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_owner uuid;
begin
  if (select count(*) from public.profile_post_likes
        where user_id = new.user_id and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'You are doing that too fast. Wait a moment.';
  end if;
  select user_id into v_owner from public.profile_posts where id = new.post_id;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_owner and b.blocked_id = new.user_id)
                or (b.blocker_id = new.user_id and b.blocked_id = v_owner)) then
    raise exception 'You cannot interact with this user.';
  end if;
  return new;
end;
$$;
create trigger profile_post_likes_before_insert
  before insert on public.profile_post_likes
  for each row execute function public.trg_post_likes_before_insert();

create or replace function public.trg_post_comments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_owner uuid;
begin
  if (select count(*) from public.profile_post_comments
        where user_id = new.user_id and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'You are commenting too fast. Wait a moment.';
  end if;
  if (select count(*) from public.profile_post_comments where post_id = new.post_id) >= 200 then
    raise exception 'This post has reached the comment limit.';
  end if;
  select user_id into v_owner from public.profile_posts where id = new.post_id;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_owner and b.blocked_id = new.user_id)
                or (b.blocker_id = new.user_id and b.blocked_id = v_owner)) then
    raise exception 'You cannot interact with this user.';
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;
create trigger profile_post_comments_before_insert
  before insert on public.profile_post_comments
  for each row execute function public.trg_post_comments_before_insert();

revoke all on function public.trg_post_likes_before_insert() from public, anon, authenticated;
revoke all on function public.trg_post_comments_before_insert() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Counts for a set of posts (SECURITY INVOKER: RLS decides what is visible)
-- ---------------------------------------------------------------------------
create or replace function public.get_post_social(p_ids uuid[])
returns table (post_id uuid, likes integer, liked boolean, comments integer)
language sql
stable
security invoker
set search_path = public
as $$
  select p.id,
         (select count(*)::int from public.profile_post_likes l where l.post_id = p.id),
         exists (select 1 from public.profile_post_likes l where l.post_id = p.id and l.user_id = auth.uid()),
         (select count(*)::int from public.profile_post_comments c where c.post_id = p.id)
  from unnest(p_ids[1:60]) as p(id);
$$;
revoke all on function public.get_post_social(uuid[]) from public, anon;
grant execute on function public.get_post_social(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Comments with author info (profiles RLS is own-row only, hence DEFINER)
-- Hides authors who blocked me or whom I blocked. Newest first, 30 per page.
-- ---------------------------------------------------------------------------
create or replace function public.list_post_comments(p_post uuid, p_before timestamptz default null)
returns table (
  id uuid, user_id uuid, username text, full_name text, avatar_url text,
  body text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_owner uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  select pp.user_id into v_owner from public.profile_posts pp where pp.id = p_post;
  if v_owner is null or not public.profile_is_visible(v_owner) then
    return;
  end if;
  return query
    select c.id, c.user_id, pr.username, pr.full_name, pr.avatar_url, c.body, c.created_at
    from public.profile_post_comments c
    join public.profiles pr on pr.id = c.user_id
    where c.post_id = p_post
      and (p_before is null or c.created_at < p_before)
      and not exists (select 1 from public.user_blocks b
                      where (b.blocker_id = v_me and b.blocked_id = c.user_id)
                         or (b.blocker_id = c.user_id and b.blocked_id = v_me))
    order by c.created_at desc
    limit 30;
end;
$$;
revoke all on function public.list_post_comments(uuid, timestamptz) from public, anon;
grant execute on function public.list_post_comments(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Reports (read them in the Supabase dashboard)
-- ---------------------------------------------------------------------------
create table public.profile_post_comment_reports (
  id               uuid primary key default gen_random_uuid(),
  comment_id       uuid not null,
  post_id          uuid,
  reported_user_id uuid,
  reporter_id      uuid not null references auth.users(id) on delete cascade,
  reason           text not null check (char_length(reason) between 3 and 300),
  body_snapshot    text,
  created_at       timestamptz not null default now(),
  unique (comment_id, reporter_id)
);
alter table public.profile_post_comment_reports enable row level security; -- no policies: service role only

create or replace function public.report_post_comment(p_cid uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  c public.profile_post_comments%rowtype;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  select * into c from public.profile_post_comments where id = p_cid;
  if not found or not exists (select 1 from public.profile_posts pp where pp.id = c.post_id) then
    raise exception 'Comment not found';
  end if;
  if not public.profile_is_visible((select pp.user_id from public.profile_posts pp where pp.id = c.post_id)) then
    raise exception 'Comment not found';
  end if;
  if c.user_id = v_me then raise exception 'You cannot report your own comment'; end if;
  insert into public.profile_post_comment_reports (comment_id, post_id, reported_user_id, reporter_id, reason, body_snapshot)
  values (c.id, c.post_id, c.user_id, v_me, left(btrim(p_reason), 300), c.body)
  on conflict (comment_id, reporter_id) do nothing;
end;
$$;
revoke all on function public.report_post_comment(uuid, text) from public, anon;
grant execute on function public.report_post_comment(uuid, text) to authenticated;
