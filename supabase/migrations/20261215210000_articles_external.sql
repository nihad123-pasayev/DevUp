-- Articles written somewhere else (dev.to, Hashnode, Medium...): the learner shares the link.
alter table public.articles
  add column external_url text
    check (external_url is null or (external_url ~* '^https?://[^[:space:]]+$' and char_length(external_url) between 10 and 400)),
  add column source text;

create or replace function public._art_host(p_url text)
returns text language sql immutable set search_path to 'public' as $$
  select regexp_replace(lower(substring(p_url from '^https?://([^/:?#]+)')), '^www\.', '');
$$;

-- Name of a known platform, or null when the site is not on the trusted list.
create or replace function public._art_known(p_host text)
returns text language sql immutable set search_path to 'public' as $$
  select case
    when p_host = 'dev.to' then 'dev.to'
    when p_host = 'hashnode.com' or p_host like '%.hashnode.dev' then 'Hashnode'
    when p_host = 'medium.com' or p_host like '%.medium.com' then 'Medium'
    when p_host = 'linkedin.com' then 'LinkedIn'
    when p_host = 'github.com' or p_host like '%.github.io' then 'GitHub'
    when p_host = 'substack.com' or p_host like '%.substack.com' then 'Substack'
    when p_host = 'freecodecamp.org' then 'freeCodeCamp'
    when p_host = 'hackernoon.com' then 'HackerNoon'
    when p_host like '%.notion.site' then 'Notion'
    else null end;
$$;
revoke all on function public._art_host(text), public._art_known(text) from public, anon, authenticated;

create or replace function public.save_external_article(
  p_id uuid, p_title text, p_summary text, p_url text, p_field text, p_tags text[],
  p_cover text, p_project uuid, p_live text, p_repo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  uid uuid := auth.uid();
  a public.articles;
  v_title text := btrim(coalesce(p_title, ''));
  v_sum text := btrim(coalesce(p_summary, ''));
  v_url text := btrim(coalesce(p_url, ''));
  v_live text := nullif(btrim(coalesce(p_live, '')), '');
  v_repo text := nullif(btrim(coalesce(p_repo, '')), '');
  v_cover text := nullif(btrim(coalesce(p_cover, '')), '');
  v_tags text[]; v_host text; v_known text; v_status text := 'pending';
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  if not public.mfa_ok() then raise exception 'Two-step verification required'; end if;
  if char_length(v_title) < 5 or char_length(v_title) > 120 then raise exception 'The title needs 5 to 120 characters.'; end if;
  if char_length(v_sum) < 30 or char_length(v_sum) > 280 then raise exception 'Write a short summary (30 to 280 characters).'; end if;
  if v_url !~* '^https?://[^[:space:]]+$' or char_length(v_url) < 10 or char_length(v_url) > 400 then
    raise exception 'Enter the full link of your article (starting with https://).';
  end if;
  v_host := public._art_host(v_url);
  if v_host is null or position('.' in v_host) = 0 then raise exception 'This link does not look right.'; end if;
  if p_field is null or p_field not in ('Web','Backend','Mobile','Cybersecurity','Data','Artificial Intelligence','DevOps & Cloud') then
    raise exception 'Choose a field.';
  end if;
  if v_live is not null and (v_live !~* '^https?://[^[:space:]]+$' or char_length(v_live) > 300 or char_length(v_live) < 10) then raise exception 'The live link must start with http:// or https://'; end if;
  if v_repo is not null and (v_repo !~* '^https?://[^[:space:]]+$' or char_length(v_repo) > 300 or char_length(v_repo) < 10) then raise exception 'The repository link must start with http:// or https://'; end if;
  if v_cover is not null and left(v_cover, 37) <> uid::text || '/' then raise exception 'Invalid cover image.'; end if;
  if p_project is not null and not exists (
       select 1 from public.user_progress up join public.lessons l on l.id = up.lesson_id
       where up.user_id = uid and up.lesson_id = p_project and up.status = 'completed' and l.kind = 'project') then
    raise exception 'You can only attach a project you have completed.';
  end if;
  if public._art_banned(v_title || ' ' || v_sum) then raise exception 'The text contains words that are not allowed.'; end if;
  if exists (select 1 from public.articles x
             where lower(x.external_url) = lower(v_url) and x.id is distinct from p_id and x.status <> 'rejected') then
    raise exception 'This link has already been shared.';
  end if;

  select coalesce(array_agg(x), '{}') into v_tags from (
    select distinct t as x from (
      select lower(btrim(t)) as t from unnest(coalesce(p_tags, '{}')) as t) s
    where t ~ '^[a-z0-9][a-z0-9+#.-]{0,23}$' limit 5) q;

  if p_id is null then
    insert into public.articles (user_id, title) values (uid, v_title) returning * into a;
  else
    select * into a from public.articles where id = p_id and user_id = uid for update;
    if a.id is null then raise exception 'Article not found.'; end if;
    if a.external_url is null then raise exception 'This article is written on DevUp.'; end if;
  end if;
  if (select count(*) from public.articles
      where user_id = uid and submitted_at > now() - interval '1 day' and id <> a.id) >= 2 then
    raise exception 'You can send at most 2 articles for review per day.';
  end if;

  v_known := public._art_known(v_host);
  update public.articles
     set title = v_title, summary = v_sum, body = '', field = p_field, tags = v_tags,
         cover_path = v_cover, project_lesson_id = p_project, live_url = v_live, repo_url = v_repo,
         external_url = v_url, source = coalesce(v_known, v_host),
         status = 'pending', reject_reason = null, updated_at = now(), submitted_at = now()
   where id = a.id;

  -- trusted author and a known platform: published at once. Other sites always wait for review.
  if v_known is not null and (select count(*) from public.articles
                              where user_id = uid and status = 'published' and id <> a.id) >= 3 then
    perform public._article_publish(a.id);
    v_status := 'published';
  end if;
  return jsonb_build_object('id', a.id, 'status', v_status);
end $$;
revoke all on function public.save_external_article(uuid, text, text, text, text, text[], text, uuid, text, text) from public, anon;
grant execute on function public.save_external_article(uuid, text, text, text, text, text[], text, uuid, text, text) to authenticated;

-- A normal article being edited must stay a normal one (no external link set by accident).
-- Functions that list articles now also return external_url and source.
do $$
declare d text; n text;
begin
  for n in select unnest(array['get_article', 'get_public_article', 'admin_articles']) loop
    select pg_get_functiondef(p.oid) into d from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = n;
    if position($q$'live_url', a.live_url,$q$ in d) = 0 then raise exception 'pattern missing in %', n; end if;
    d := replace(d, $q$'live_url', a.live_url,$q$, $q$'external_url', a.external_url, 'source', a.source, 'live_url', a.live_url,$q$);
    execute d;
  end loop;
end $$;

-- A link article cannot be saved through the normal editor.
do $$
declare d text;
begin
  select pg_get_functiondef('public.save_article(uuid,text,text,text,text,text[],text,uuid,text,text,boolean)'::regprocedure) into d;
  if position($q$for update;$q$ in d) = 0 then raise exception 'pattern missing in save_article'; end if;
  d := replace(d, $q$for update;$q$, $q$for update;
    if a.external_url is not null then raise exception 'This article was shared as a link.'; end if;$q$);
  execute d;
end $$;

drop function public.articles_feed(text, text, text, text, text, int);
create or replace function public.articles_feed(
  p_scope text default 'all', p_field text default null, p_tag text default null,
  p_q text default null, p_sort text default 'new', p_offset int default 0)
returns table (
  id uuid, user_id uuid, author_name text, username text, avatar_url text, title text, summary text,
  field text, tags text[], cover_path text, has_project boolean, live_url text,
  published_at timestamptz, read_min int, likes int, comments int, liked boolean, featured boolean, views int,
  external_url text, source text)
language sql stable security definer set search_path to 'public' as $$
  with c as (
    select a.id, a.user_id, au.author_name, au.username, au.avatar_url, a.title, a.summary, a.field, a.tags,
           a.cover_path, a.project_lesson_id is not null as has_project, a.live_url, a.published_at,
           greatest(1, ceil(char_length(a.body) / 1100.0))::int as read_min,
           (select count(*)::int from public.article_likes l where l.article_id = a.id) as likes,
           (select count(*)::int from public.article_comments m where m.article_id = a.id) as comments,
           exists (select 1 from public.article_likes l where l.article_id = a.id and l.user_id = auth.uid()) as liked,
           a.featured_at is not null as featured, a.views, a.external_url, a.source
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
revoke all on function public.articles_feed(text, text, text, text, text, int) from public, anon;
grant execute on function public.articles_feed(text, text, text, text, text, int) to authenticated;

drop function public.my_articles();
create or replace function public.my_articles()
returns table (
  id uuid, title text, summary text, field text, tags text[], cover_path text, status text, reject_reason text,
  updated_at timestamptz, published_at timestamptz, likes int, comments int, views int, source text)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.title, a.summary, a.field, a.tags, a.cover_path, a.status, a.reject_reason,
         a.updated_at, a.published_at,
         (select count(*)::int from public.article_likes l where l.article_id = a.id),
         (select count(*)::int from public.article_comments m where m.article_id = a.id),
         a.views, a.source
  from public.articles a
  where a.user_id = auth.uid()
  order by a.updated_at desc
  limit 100;
$$;
revoke all on function public.my_articles() from public, anon;
grant execute on function public.my_articles() to authenticated;

drop function public.user_articles(text);
create or replace function public.user_articles(p_username text)
returns table (id uuid, title text, summary text, field text, cover_path text, published_at timestamptz,
               likes int, comments int, read_min int, source text)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.title, a.summary, a.field, a.cover_path, a.published_at,
         (select count(*)::int from public.article_likes l where l.article_id = a.id),
         (select count(*)::int from public.article_comments m where m.article_id = a.id),
         greatest(1, ceil(char_length(a.body) / 1100.0))::int, a.source
  from public.articles a join public.profiles pr on pr.id = a.user_id
  where auth.uid() is not null and pr.username = lower(p_username) and a.status = 'published'
    and public.profile_is_visible(a.user_id) and not public._art_blocked(auth.uid(), a.user_id)
  order by a.published_at desc limit 30;
$$;
revoke all on function public.user_articles(text) from public, anon;
grant execute on function public.user_articles(text) to authenticated;
