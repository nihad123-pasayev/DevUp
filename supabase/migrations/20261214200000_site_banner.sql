-- One short notice shown on the site. Everyone reads it; only the admin-actions function writes it.
create table if not exists public.site_banner (
  id boolean primary key default true check (id),
  message text not null default '' check (char_length(message) <= 200),
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.site_banner enable row level security;
drop policy if exists site_banner_read on public.site_banner;
create policy site_banner_read on public.site_banner for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.site_banner from anon, authenticated;
grant select on public.site_banner to anon, authenticated;
