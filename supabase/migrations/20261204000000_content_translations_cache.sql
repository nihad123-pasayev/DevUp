-- Cache for auto-translated lesson/quiz/lab content. Each English text is translated once per language.
create table if not exists public.content_translations (
  lang text not null check (lang in ('az','ru','tr')),
  src_hash text not null,
  src text not null,
  tr text not null,
  created_at timestamptz not null default now(),
  primary key (lang, src_hash)
);
alter table public.content_translations enable row level security;
-- No policies on purpose: only the edge function (service role) reads and writes this table.
