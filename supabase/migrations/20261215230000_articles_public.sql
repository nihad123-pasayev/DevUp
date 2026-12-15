-- Public (signed-out) article list and sitemap source. Only published articles; authors who hide
-- themselves from the leaderboard show as "Anonymous learner" (via _art_author).
create or replace function public.public_articles(p_field text default null, p_offset int default 0)
returns table (
  id uuid, author_name text, title text, summary text, field text, tags text[], cover_path text,
  published_at timestamptz, source text, live_url text, likes int)
language sql stable security definer set search_path to 'public' as $$
  select a.id, au.author_name, a.title, a.summary, a.field, a.tags, a.cover_path, a.published_at, a.source, a.live_url,
         (select count(*)::int from public.article_likes l where l.article_id = a.id)
  from public.articles a
  cross join lateral public._art_author(a.user_id) au
  where a.status = 'published'
    and (p_field is null or p_field = '' or a.field = p_field)
  order by a.featured_at desc nulls last, a.published_at desc
  limit 24 offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.public_article_index()
returns table (id uuid, updated_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.updated_at from public.articles a
  where a.status = 'published' order by a.published_at desc limit 2000;
$$;

revoke all on function public.public_articles(text, int), public.public_article_index() from public;
grant execute on function public.public_articles(text, int), public.public_article_index() to anon, authenticated;
