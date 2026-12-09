-- IT dictionary: terms, search helpers, and a log of searches that found nothing.
-- The first 132 terms were loaded as data (it_terms_seed) straight into the database.
create table public.it_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null,
  slug text not null unique,
  aliases text[] not null default '{}',
  category text not null default 'General',
  short text not null,
  created_at timestamptz not null default now(),
  constraint it_terms_short_len check (char_length(short) between 10 and 600)
);
create index it_terms_term_lower_idx on public.it_terms (lower(term) text_pattern_ops);
alter table public.it_terms enable row level security;
create policy "authenticated read terms" on public.it_terms for select to authenticated using (true);
create policy "mfa required" on public.it_terms as restrictive for all to authenticated using ((select public.mfa_ok()));

create table public.term_misses (
  term text primary key,
  hits int not null default 1,
  last_at timestamptz not null default now()
);
alter table public.term_misses enable row level security;
create policy "mfa required" on public.term_misses as restrictive for all to authenticated using ((select public.mfa_ok()));

-- search_terms(p_q): exact, alias, prefix, then contains. Max 8 rows.
-- get_term(p_q): exact match on term or alias.
-- log_term_miss(p_q): counts searches with no result (security definer).
-- (function bodies: see the applied migration "it_terms")
