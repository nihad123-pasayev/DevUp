-- Articles: users write about their finished projects and share them.
-- Every write goes through a SECURITY DEFINER function that checks sign-in, 2FA, limits and blocks.
-- Tables have RLS on and no direct write policies (except project_links, which is the user's own data).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.articles (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  title             text not null check (char_length(btrim(title)) between 1 and 120),
  summary           text not null default '' check (char_length(summary) <= 280),
  body              text not null default '' check (char_length(body) <= 40000),
  field             text,
  tags              text[] not null default '{}' check (cardinality(tags) <= 5),
  cover_path        text,
  project_lesson_id uuid references public.lessons(id) on delete set null,
  live_url          text check (live_url is null or (live_url ~* '^https?://[^[:space:]]+$' and char_length(live_url) between 10 and 300)),
  repo_url          text check (repo_url is null or (repo_url ~* '^https?://[^[:space:]]+$' and char_length(repo_url) between 10 and 300)),
  status            text not null default 'draft' check (status in ('draft', 'pending', 'published', 'rejected')),
  reject_reason     text,
  featured_at       timestamptz,
  views             int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  submitted_at      timestamptz,
  published_at      timestamptz
);
create index articles_feed_idx on public.articles (status, published_at desc);
create index articles_user_idx on public.articles (user_id, updated_at desc);

create table public.article_likes (
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (article_id, user_id)
);

create table public.article_comments (
  id         uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index article_comments_article_idx on public.article_comments (article_id, created_at desc);

create table public.article_reports (
  article_id  uuid not null references public.articles(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason      text not null default '' check (char_length(reason) <= 300),
  created_at  timestamptz not null default now(),
  primary key (article_id, reporter_id)
);

-- Coins stay with the author even if the article is deleted later.
create table public.article_rewards (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  article_id uuid unique references public.articles(id) on delete set null,
  coins      int not null,
  created_at timestamptz not null default now()
);
create index article_rewards_user_idx on public.article_rewards (user_id, created_at desc);

-- The live (deployed) link of a finished project, kept by the user.
create table public.project_links (
  user_id    uuid not null references auth.users(id) on delete cascade,
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  live_url   text not null check (live_url ~* '^https?://[^[:space:]]+$' and char_length(live_url) between 10 and 300),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.articles         enable row level security;
alter table public.article_likes    enable row level security;
alter table public.article_comments enable row level security;
alter table public.article_reports  enable row level security;
alter table public.article_rewards  enable row level security;
alter table public.project_links    enable row level security;

create policy "mfa required" on public.articles
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.article_likes
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.article_comments
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.article_reports
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.article_rewards
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "mfa required" on public.project_links
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

create policy "read own articles" on public.articles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "read own rewards" on public.article_rewards
  for select to authenticated using (user_id = (select auth.uid()));

create policy "own links read" on public.project_links
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own links add" on public.project_links
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own links change" on public.project_links
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own links remove" on public.project_links
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Site wiring: Saved accepts articles, coins include article rewards
-- ---------------------------------------------------------------------------
alter table public.saved_items drop constraint saved_items_item_type_check;
alter table public.saved_items add constraint saved_items_item_type_check
  check (item_type = any (array['resource','question','idea','lesson','link','mistake','job','article']));

create or replace function public.dc_coins(p_user uuid)
returns integer
language sql stable security definer
set search_path to 'public'
as $$
  select greatest(0,
         coalesce((select sum(coins) from public.challenge_sets where user_id = p_user and completed_at is not null), 0)
       - coalesce((select sum(cost) from public.challenge_skips where user_id = p_user), 0)
       + coalesce((select sum(coins) from public.sim_events where user_id = p_user), 0)
       + coalesce((select sum(coins) from public.article_rewards where user_id = p_user), 0)
       - coalesce((select sum(cost) from public.coin_spends where user_id = p_user), 0))::int;
$$;

-- ---------------------------------------------------------------------------
-- Storage: cover images (public read, upload into your own folder)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('article-covers', 'article-covers', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "article covers upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'article-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "article covers delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'article-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Helpers (not callable from the browser)
-- ---------------------------------------------------------------------------
create or replace function public._art_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_blocks k
                 where (k.blocker_id = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id = a));
$$;

create or replace function public._art_banned(p text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.moderation_words w
    where length(regexp_replace(lower(w.word), '[^[:alnum:] ]', '', 'g')) >= 3
      and lower(p) ~ ('\m' || regexp_replace(lower(w.word), '[^[:alnum:] ]', '', 'g') || '\M'));
$$;

create or replace function public._art_author(p_uid uuid)
returns table (author_name text, username text, avatar_url text)
language sql stable security definer set search_path to 'public' as $$
  select case when pr.show_on_leaderboard is false then 'Anonymous learner'
              else coalesce(nullif(btrim(pr.full_name), ''), pr.username, 'Learner') end,
         case when pr.show_on_leaderboard is false then null else pr.username end,
         case when pr.show_on_leaderboard is false then null else pr.avatar_url end
  from public.profiles pr where pr.id = p_uid;
$$;

-- Publishes an article: reward (max 2 a week), note to the author, note to followers (first time only).
create or replace function public._article_publish(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare a public.articles; v_first boolean; v_name text; v_reward int := 0; f record;
begin
  select published_at is null into v_first from public.articles where id = p_id;
  update public.articles
     set status = 'published', published_at = coalesce(published_at, now()),
         reject_reason = null, updated_at = now()
   where id = p_id returning * into a;
  if a.id is null then return; end if;

  if not exists (select 1 from public.article_rewards where article_id = a.id)
     and (select count(*) from public.article_rewards
          where user_id = a.user_id and created_at > now() - interval '7 days') < 2 then
    insert into public.article_rewards (user_id, article_id, coins) values (a.user_id, a.id, 30);
    v_reward := 30;
  end if;

  insert into public.notifications (user_id, type, title, body, data)
  values (a.user_id, 'update', 'Your article is live',
          left(a.title, 100) || case when v_reward > 0 then ' (+' || v_reward || ' coins)' else '' end,
          jsonb_build_object('kind', 'article', 'link', '/articles/' || a.id));

  if v_first then
    select author_name into v_name from public._art_author(a.user_id);
    for f in select follower_id from public.follows where following_id = a.user_id limit 300 loop
      perform public.notify_social(f.follower_id, a.user_id, 'article', 'New article',
        coalesce(v_name, 'Someone') || ': ' || left(a.title, 80), '/articles/' || a.id, a.id);
    end loop;
  end if;
end $$;
revoke all on function public._art_blocked(uuid, uuid), public._art_banned(text),
  public._art_author(uuid), public._article_publish(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------
create or replace function public.save_article(
  p_id uuid, p_title text, p_summary text, p_body text, p_field text, p_tags text[],
  p_cover text, p_project uuid, p_live text, p_repo text, p_submit boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  uid uuid := auth.uid();
  a public.articles;
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := coalesce(p_body, '');
  v_sum text := btrim(coalesce(p_summary, ''));
  v_tags text[];
  v_live text := nullif(btrim(coalesce(p_live, '')), '');
  v_repo text := nullif(btrim(coalesce(p_repo, '')), '');
  v_cover text := nullif(btrim(coalesce(p_cover, '')), '');
  v_status text; v_id uuid;
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  if not public.mfa_ok() then raise exception 'Two-step verification required'; end if;

  if char_length(v_title) < 1 or char_length(v_title) > 120 then raise exception 'Write a title (up to 120 characters).'; end if;
  if char_length(v_body) > 40000 then raise exception 'The article is too long.'; end if;
  if p_field is not null and p_field not in ('Web','Backend','Mobile','Cybersecurity','Data','Artificial Intelligence','DevOps & Cloud') then
    raise exception 'Choose a valid field.';
  end if;
  if v_live is not null and (v_live !~* '^https?://[^[:space:]]+$' or char_length(v_live) > 300 or char_length(v_live) < 10) then raise exception 'The live link must start with http:// or https://'; end if;
  if v_repo is not null and (v_repo !~* '^https?://[^[:space:]]+$' or char_length(v_repo) > 300 or char_length(v_repo) < 10) then raise exception 'The repository link must start with http:// or https://'; end if;
  if v_cover is not null and left(v_cover, 37) <> uid::text || '/' then raise exception 'Invalid cover image.'; end if;
  if p_project is not null and not exists (
       select 1 from public.user_progress up join public.lessons l on l.id = up.lesson_id
       where up.user_id = uid and up.lesson_id = p_project and up.status = 'completed' and l.kind = 'project') then
    raise exception 'You can only attach a project you have completed.';
  end if;

  select coalesce(array_agg(x), '{}') into v_tags from (
    select distinct t as x from (
      select lower(btrim(t)) as t from unnest(coalesce(p_tags, '{}')) as t) s
    where t ~ '^[a-z0-9][a-z0-9+#.-]{0,23}$' limit 5) q;

  if v_sum = '' then
    v_sum := left(btrim(regexp_replace(regexp_replace(v_body, '```[\s\S]*?```', ' ', 'g'), '[#>*_`\[\]\(\)!-]+', ' ', 'g')), 200);
    v_sum := regexp_replace(v_sum, '\s+', ' ', 'g');
  end if;
  v_sum := left(v_sum, 280);

  if p_id is null then
    insert into public.articles (user_id, title) values (uid, v_title) returning * into a;
  else
    select * into a from public.articles where id = p_id and user_id = uid for update;
    if a.id is null then raise exception 'Article not found.'; end if;
  end if;

  if p_submit then
    if char_length(v_title) < 5 then raise exception 'The title needs at least 5 characters.'; end if;
    if char_length(v_body) < 400 then raise exception 'Write at least 400 characters before you send it for review.'; end if;
    if p_field is null then raise exception 'Choose a field.'; end if;
    if public._art_banned(v_title || ' ' || v_sum || ' ' || v_body) then
      raise exception 'The article contains words that are not allowed.';
    end if;
    if (select count(*) from public.articles
        where user_id = uid and submitted_at > now() - interval '1 day' and id <> a.id) >= 2 then
      raise exception 'You can send at most 2 articles for review per day.';
    end if;
    v_status := 'pending';
  else
    if a.status = 'published' then raise exception 'Send the changes for review to update a published article.'; end if;
    v_status := 'draft';
  end if;

  update public.articles
     set title = v_title, summary = v_sum, body = v_body, field = p_field, tags = v_tags,
         cover_path = v_cover, project_lesson_id = p_project, live_url = v_live, repo_url = v_repo,
         status = v_status, reject_reason = null, updated_at = now(),
         submitted_at = case when p_submit then now() else submitted_at end
   where id = a.id;

  if p_submit and (select count(*) from public.articles
                   where user_id = uid and status = 'published' and id <> a.id) >= 3 then
    perform public._article_publish(a.id);   -- trusted author: three approved articles already
    v_status := 'published';
  end if;
  return jsonb_build_object('id', a.id, 'status', v_status);
end $$;

create or replace function public.delete_article(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.mfa_ok() then raise exception 'Please sign in.'; end if;
  delete from public.articles where id = p_id and user_id = auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
create or replace function public.articles_feed(
  p_scope text default 'all', p_field text default null, p_tag text default null,
  p_q text default null, p_sort text default 'new', p_offset int default 0)
returns table (
  id uuid, user_id uuid, author_name text, username text, avatar_url text, title text, summary text,
  field text, tags text[], cover_path text, has_project boolean, live_url text,
  published_at timestamptz, read_min int, likes int, comments int, liked boolean, featured boolean, views int)
language sql stable security definer set search_path to 'public' as $$
  with c as (
    select a.id, a.user_id, au.author_name, au.username, au.avatar_url, a.title, a.summary, a.field, a.tags,
           a.cover_path, a.project_lesson_id is not null as has_project, a.live_url, a.published_at,
           greatest(1, ceil(char_length(a.body) / 1100.0))::int as read_min,
           (select count(*)::int from public.article_likes l where l.article_id = a.id) as likes,
           (select count(*)::int from public.article_comments m where m.article_id = a.id) as comments,
           exists (select 1 from public.article_likes l where l.article_id = a.id and l.user_id = auth.uid()) as liked,
           a.featured_at is not null as featured, a.views
    from public.articles a
    cross join lateral public._art_author(a.user_id) au
    where auth.uid() is not null and a.status = 'published'
      and (p_scope <> 'following' or exists (
            select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = a.user_id))
      and (p_scope <> 'featured' or a.featured_at is not null)
      and (p_field is null or p_field = '' or a.field = p_field)
      and (p_tag is null or p_tag = '' or lower(p_tag) = any (a.tags))
      and (p_q is null or btrim(p_q) = '' or a.title ilike '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
           or a.summary ilike '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
           or lower(btrim(p_q)) = any (a.tags))
      and not public._art_blocked(auth.uid(), a.user_id))
  select * from c
  order by case when p_sort = 'top' then c.likes end desc nulls last, c.published_at desc
  limit 12 offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.my_articles()
returns table (
  id uuid, title text, summary text, field text, tags text[], cover_path text, status text, reject_reason text,
  updated_at timestamptz, published_at timestamptz, likes int, comments int, views int)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.title, a.summary, a.field, a.tags, a.cover_path, a.status, a.reject_reason,
         a.updated_at, a.published_at,
         (select count(*)::int from public.article_likes l where l.article_id = a.id),
         (select count(*)::int from public.article_comments m where m.article_id = a.id),
         a.views
  from public.articles a
  where a.user_id = auth.uid()
  order by a.updated_at desc
  limit 100;
$$;

create or replace function public.get_article(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare a public.articles; au record; r jsonb; v_proj text; v_pfield text;
begin
  if auth.uid() is null then return null; end if;
  select * into a from public.articles where id = p_id;
  if a.id is null then return null; end if;
  if a.status <> 'published' and a.user_id <> auth.uid() and not public.is_admin() then return null; end if;
  if a.user_id <> auth.uid() and public._art_blocked(auth.uid(), a.user_id) then return null; end if;
  select * into au from public._art_author(a.user_id);
  if a.project_lesson_id is not null then
    select coalesce(nullif(lc.lab_data ->> 'title', ''), l.title), rm.field into v_proj, v_pfield
    from public.lessons l
    left join public.lesson_content lc on lc.lesson_id = l.id
    left join public.stages s on s.id = l.stage_id
    left join public.roadmaps rm on rm.id = s.roadmap_id
    where l.id = a.project_lesson_id;
  end if;
  r := jsonb_build_object(
    'id', a.id, 'user_id', a.user_id, 'title', a.title, 'summary', a.summary, 'body', a.body,
    'field', a.field, 'tags', to_jsonb(a.tags), 'cover_path', a.cover_path,
    'live_url', a.live_url, 'repo_url', a.repo_url, 'status', a.status, 'reject_reason', a.reject_reason,
    'published_at', a.published_at, 'updated_at', a.updated_at, 'views', a.views,
    'featured', a.featured_at is not null,
    'project_lesson_id', a.project_lesson_id, 'project_title', v_proj, 'project_field', v_pfield,
    'author_name', au.author_name, 'username', au.username, 'avatar_url', au.avatar_url,
    'is_owner', a.user_id = auth.uid(),
    'read_min', greatest(1, ceil(char_length(a.body) / 1100.0))::int,
    'likes', (select count(*) from public.article_likes l where l.article_id = a.id),
    'comments', (select count(*) from public.article_comments m where m.article_id = a.id),
    'liked', exists (select 1 from public.article_likes l where l.article_id = a.id and l.user_id = auth.uid()),
    'saved', exists (select 1 from public.saved_items s where s.user_id = auth.uid() and s.item_type = 'article' and s.item_id = a.id::text),
    'reported', exists (select 1 from public.article_reports rp where rp.article_id = a.id and rp.reporter_id = auth.uid()));
  return r;
end $$;

-- For the public share page (no sign-in needed): published articles only.
create or replace function public.get_public_article(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare a public.articles; au record; v_proj text;
begin
  select * into a from public.articles where id = p_id and status = 'published';
  if a.id is null then return null; end if;
  select * into au from public._art_author(a.user_id);
  if a.project_lesson_id is not null then
    select coalesce(nullif(lc.lab_data ->> 'title', ''), l.title) into v_proj
    from public.lessons l left join public.lesson_content lc on lc.lesson_id = l.id
    where l.id = a.project_lesson_id;
  end if;
  return jsonb_build_object(
    'id', a.id, 'title', a.title, 'summary', a.summary, 'body', a.body, 'field', a.field,
    'tags', to_jsonb(a.tags), 'cover_path', a.cover_path, 'live_url', a.live_url, 'repo_url', a.repo_url,
    'published_at', a.published_at, 'project_title', v_proj,
    'author_name', au.author_name, 'avatar_url', au.avatar_url,
    'read_min', greatest(1, ceil(char_length(a.body) / 1100.0))::int,
    'likes', (select count(*) from public.article_likes l where l.article_id = a.id),
    'comments', (select count(*) from public.article_comments m where m.article_id = a.id));
end $$;

create or replace function public.article_view(p_id uuid)
returns void language sql security definer set search_path to 'public' as $$
  update public.articles set views = views + 1
  where id = p_id and status = 'published' and user_id is distinct from auth.uid();
$$;

create or replace function public.user_articles(p_username text)
returns table (id uuid, title text, summary text, field text, cover_path text, published_at timestamptz,
               likes int, comments int, read_min int)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.title, a.summary, a.field, a.cover_path, a.published_at,
         (select count(*)::int from public.article_likes l where l.article_id = a.id),
         (select count(*)::int from public.article_comments m where m.article_id = a.id),
         greatest(1, ceil(char_length(a.body) / 1100.0))::int
  from public.articles a join public.profiles pr on pr.id = a.user_id
  where auth.uid() is not null and pr.username = lower(p_username) and a.status = 'published'
    and public.profile_is_visible(a.user_id) and not public._art_blocked(auth.uid(), a.user_id)
  order by a.published_at desc limit 30;
$$;

-- ---------------------------------------------------------------------------
-- Likes, comments, reports
-- ---------------------------------------------------------------------------
create or replace function public.article_like(p_id uuid, p_like boolean)
returns int language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); a public.articles; v_name text;
begin
  if uid is null or not public.mfa_ok() then raise exception 'Please sign in.'; end if;
  select * into a from public.articles where id = p_id and status = 'published';
  if a.id is null then raise exception 'Article not found.'; end if;
  if public._art_blocked(uid, a.user_id) then raise exception 'You cannot interact with this user.'; end if;
  if p_like then
    if (select count(*) from public.article_likes where user_id = uid and created_at > now() - interval '1 minute') >= 60 then
      raise exception 'You are doing that too fast. Wait a moment.';
    end if;
    insert into public.article_likes (article_id, user_id) values (p_id, uid) on conflict do nothing;
    if found then
      select author_name into v_name from public._art_author(uid);
      perform public.notify_social(a.user_id, uid, 'like', 'Someone liked your article',
        coalesce(v_name, 'Someone') || ' liked "' || left(a.title, 60) || '"', '/articles/' || a.id, a.id);
    end if;
  else
    delete from public.article_likes where article_id = p_id and user_id = uid;
  end if;
  return (select count(*)::int from public.article_likes where article_id = p_id);
end $$;

create or replace function public.add_article_comment(p_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); a public.articles; v_body text := btrim(coalesce(p_body, '')); v_id uuid; v_name text;
begin
  if uid is null or not public.mfa_ok() then raise exception 'Please sign in.'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 500 then raise exception 'A comment can have 1 to 500 characters.'; end if;
  select * into a from public.articles where id = p_id and status = 'published';
  if a.id is null then raise exception 'Article not found.'; end if;
  if public._art_blocked(uid, a.user_id) then raise exception 'You cannot interact with this user.'; end if;
  if (select count(*) from public.article_comments where user_id = uid and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'You are commenting too fast. Wait a moment.';
  end if;
  if (select count(*) from public.article_comments where article_id = p_id) >= 300 then
    raise exception 'This article has reached the comment limit.';
  end if;
  if public._art_banned(v_body) then raise exception 'The comment contains words that are not allowed.'; end if;
  insert into public.article_comments (article_id, user_id, body) values (p_id, uid, v_body) returning id into v_id;
  select author_name into v_name from public._art_author(uid);
  perform public.notify_social(a.user_id, uid, 'comment', 'New comment on your article',
    coalesce(v_name, 'Someone') || ': ' || left(v_body, 80), '/articles/' || a.id, a.id);
  return v_id;
end $$;

create or replace function public.get_article_comments(p_id uuid, p_before timestamptz default null)
returns table (id uuid, user_id uuid, author_name text, username text, avatar_url text, body text,
               created_at timestamptz, mine boolean, can_delete boolean)
language sql stable security definer set search_path to 'public' as $$
  select c.id, c.user_id, au.author_name, au.username, au.avatar_url, c.body, c.created_at,
         c.user_id = auth.uid(),
         c.user_id = auth.uid() or a.user_id = auth.uid() or public.is_admin()
  from public.article_comments c
  join public.articles a on a.id = c.article_id
  cross join lateral public._art_author(c.user_id) au
  where auth.uid() is not null and c.article_id = p_id
    and (a.status = 'published' or a.user_id = auth.uid())
    and (p_before is null or c.created_at < p_before)
    and not public._art_blocked(auth.uid(), c.user_id)
  order by c.created_at desc limit 30;
$$;

create or replace function public.delete_article_comment(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.mfa_ok() then raise exception 'Please sign in.'; end if;
  delete from public.article_comments c
   where c.id = p_id
     and (c.user_id = auth.uid()
          or exists (select 1 from public.articles a where a.id = c.article_id and a.user_id = auth.uid()));
end $$;

create or replace function public.report_article(p_id uuid, p_reason text default '')
returns void language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not public.mfa_ok() then raise exception 'Please sign in.'; end if;
  if not exists (select 1 from public.articles where id = p_id and status = 'published') then
    raise exception 'Article not found.';
  end if;
  insert into public.article_reports (article_id, reporter_id, reason)
  values (p_id, uid, left(btrim(coalesce(p_reason, '')), 300)) on conflict do nothing;
  -- three different readers reporting hides the article until an admin looks at it
  if (select count(*) from public.article_reports where article_id = p_id) >= 3 then
    update public.articles set status = 'pending', updated_at = now() where id = p_id and status = 'published';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
create or replace function public.admin_articles(p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  perform public.admin_guard();
  select coalesce(jsonb_agg(x.j order by x.s desc), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'id', a.id, 'user_id', a.user_id, 'title', a.title, 'summary', a.summary, 'body', a.body,
      'field', a.field, 'tags', to_jsonb(a.tags), 'live_url', a.live_url, 'repo_url', a.repo_url,
      'status', a.status, 'reject_reason', a.reject_reason, 'featured', a.featured_at is not null,
      'submitted_at', a.submitted_at, 'published_at', a.published_at, 'views', a.views,
      'author', coalesce(nullif(btrim(pr.full_name), ''), pr.username, 'User'), 'username', pr.username,
      'likes', (select count(*) from public.article_likes l where l.article_id = a.id),
      'comments', (select count(*) from public.article_comments m where m.article_id = a.id),
      'reports', (select count(*) from public.article_reports rp where rp.article_id = a.id),
      'report_reasons', coalesce((select jsonb_agg(rp.reason) from (
          select reason from public.article_reports where article_id = a.id and reason <> '' order by created_at desc limit 5) rp), '[]'::jsonb)
    ) as j, coalesce(a.submitted_at, a.updated_at) as s
    from public.articles a left join public.profiles pr on pr.id = a.user_id
    where a.status <> 'draft'
      and (p_status = 'all'
           or (p_status = 'reported' and exists (select 1 from public.article_reports rp where rp.article_id = a.id))
           or a.status = p_status)
    order by coalesce(a.submitted_at, a.updated_at) desc limit 100) x;
  return r;
end $$;

create or replace function public.admin_review_article(p_id uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare a public.articles;
begin
  perform public.admin_guard();
  select * into a from public.articles where id = p_id;
  if a.id is null then raise exception 'Article not found'; end if;
  if p_action = 'approve' then
    perform public._article_publish(p_id);
    delete from public.article_reports where article_id = p_id;
  elsif p_action = 'reject' then
    update public.articles set status = 'rejected', featured_at = null, updated_at = now(),
           reject_reason = left(coalesce(nullif(btrim(p_reason), ''), 'It does not meet the article rules.'), 300)
     where id = p_id;
    insert into public.notifications (user_id, type, title, body, data)
    values (a.user_id, 'update', 'Your article needs changes',
            left(a.title, 80) || ' — ' || left(coalesce(nullif(btrim(p_reason), ''), 'It does not meet the article rules.'), 160),
            jsonb_build_object('kind', 'article', 'link', '/articles/' || a.id));
  elsif p_action = 'feature' then
    update public.articles set featured_at = now() where id = p_id and status = 'published';
  elsif p_action = 'unfeature' then
    update public.articles set featured_at = null where id = p_id;
  elsif p_action = 'clear_reports' then
    delete from public.article_reports where article_id = p_id;
  elsif p_action = 'delete' then
    delete from public.articles where id = p_id;
  else
    raise exception 'Unknown action';
  end if;
  perform public.admin_log('article_' || p_action, jsonb_build_object('article', p_id, 'title', a.title, 'reason', p_reason));
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.save_article(uuid, text, text, text, text, text[], text, uuid, text, text, boolean),
  public.delete_article(uuid), public.articles_feed(text, text, text, text, text, int), public.my_articles(),
  public.get_article(uuid), public.get_public_article(uuid), public.article_view(uuid),
  public.user_articles(text), public.article_like(uuid, boolean), public.add_article_comment(uuid, text),
  public.get_article_comments(uuid, timestamptz), public.delete_article_comment(uuid),
  public.report_article(uuid, text), public.admin_articles(text), public.admin_review_article(uuid, text, text)
  from public, anon;

grant execute on function
  public.save_article(uuid, text, text, text, text, text[], text, uuid, text, text, boolean),
  public.delete_article(uuid), public.articles_feed(text, text, text, text, text, int), public.my_articles(),
  public.get_article(uuid), public.user_articles(text), public.article_like(uuid, boolean),
  public.add_article_comment(uuid, text), public.get_article_comments(uuid, timestamptz),
  public.delete_article_comment(uuid), public.report_article(uuid, text),
  public.admin_articles(text), public.admin_review_article(uuid, text, text)
  to authenticated;

grant execute on function public.get_public_article(uuid), public.article_view(uuid) to anon, authenticated;
