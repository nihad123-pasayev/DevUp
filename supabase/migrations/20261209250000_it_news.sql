-- Daily IT news (filled by the sync-news edge function, replaced every day)
create table public.it_news (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('hackernews', 'devto')),
  external_id text not null,
  title text not null check (char_length(title) between 1 and 300),
  url text not null check (url ~ '^https://'),
  summary text check (summary is null or char_length(summary) <= 400),
  author text,
  score integer not null default 0,
  comments integer not null default 0,
  published_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  unique (source, external_id)
);
create index it_news_rank_idx on public.it_news (published_at desc);

alter table public.it_news enable row level security;
create policy "mfa required" on public.it_news
  as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "signed in users read news" on public.it_news
  for select to authenticated using (true);
-- no insert/update/delete policies: only the service role (edge function) writes

-- Per-user switch: show the news block on the dashboard
alter table public.profiles add column if not exists show_it_news boolean not null default true;

-- 07:05 Baku time (03:05 UTC): fetch today's news; the function removes yesterday's.
select cron.schedule(
  'devup-sync-news',
  '5 3 * * *',
  $$select net.http_get(url:='https://jyibpdyxpdzanknzqmwa.supabase.co/functions/v1/sync-news', headers:='{"Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp5aWJwZHl4cGR6YW5rbnpxbXdhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA4ODA1NDgsImV4cCI6MjEwNjQ1NjU0OH0.DrwgGc3JubCS_6La6xb9nGdEgnod3FViWLyNyG0SFPE"}'::jsonb, timeout_milliseconds:=60000)$$
);
-- Safety net in case a sync fails: nothing older than 2 days stays
select cron.schedule('devup-news-cleanup', '45 3 * * *', $$delete from public.it_news where fetched_at < now() - interval '2 days'$$);
