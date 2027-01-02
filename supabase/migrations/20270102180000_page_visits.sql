-- Visitor log for the admin panel: guests and signed-in users, no IP address.
create table public.page_visits (
  id bigint generated always as identity primary key,
  visitor uuid not null,
  user_id uuid references auth.users (id) on delete cascade,
  path text not null,
  source text not null default '',
  device text not null default '',
  timezone text not null default '',
  created_at timestamptz not null default now()
);
create index page_visits_time on public.page_visits (created_at desc);
create index page_visits_visitor on public.page_visits (visitor, created_at desc);
-- no policies: rows are written and read only through the functions below
alter table public.page_visits enable row level security;
revoke all on public.page_visits from anon, authenticated;

create or replace function public.log_visit(p_visitor uuid, p_path text, p_source text, p_device text, p_timezone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_visitor is null or coalesce(p_path, '') = '' then return; end if;
  if exists (select 1 from app_admins where user_id = auth.uid()) then return; end if;
  -- flood limits, per visitor and for the whole table
  if (select count(*) from page_visits where visitor = p_visitor and created_at > now() - interval '1 hour') >= 120 then return; end if;
  if (select count(*) from page_visits where created_at > now() - interval '1 minute') >= 600 then return; end if;
  insert into page_visits (visitor, user_id, path, source, device, timezone)
  values (p_visitor, auth.uid(), left(p_path, 120), left(coalesce(p_source, ''), 80),
          left(coalesce(p_device, ''), 20), left(coalesce(p_timezone, ''), 60));
end $$;
revoke execute on function public.log_visit(uuid, text, text, text, text) from public;
grant execute on function public.log_visit(uuid, text, text, text, text) to anon, authenticated;

create or replace function public.admin_visits()
returns jsonb language plpgsql security definer set search_path = public as $$
declare today timestamptz := date_trunc('day', now() at time zone 'Asia/Baku') at time zone 'Asia/Baku';
begin
  perform admin_guard();
  delete from page_visits where created_at < now() - interval '90 days';
  return jsonb_build_object(
    'today', (select count(distinct visitor) from page_visits where created_at >= today),
    'week', (select count(distinct visitor) from page_visits where created_at >= today - interval '6 days'),
    'month', (select count(distinct visitor) from page_visits where created_at >= today - interval '29 days'),
    'guests', (select count(*) from (select visitor from page_visits where created_at >= today - interval '6 days'
      group by visitor having count(user_id) = 0) g),
    'pages', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select path as name, count(*) as n from page_visits where created_at >= today - interval '6 days'
      group by path order by 2 desc limit 12) t),
    'sources', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select source as name, count(distinct visitor) as n from page_visits
      where created_at >= today - interval '6 days' and source <> '' group by source order by 2 desc limit 10) t),
    'recent', (select coalesce(jsonb_agg(to_jsonb(t) order by t.last desc), '[]'::jsonb) from (
      select v.visitor, max(v.user_id::text) as user_id,
        (select coalesce(nullif(p.full_name, ''), p.username) from profiles p where p.id = max(v.user_id::text)::uuid) as name,
        max(v.created_at) as last, count(*) as views, max(v.device) as device, max(v.timezone) as timezone,
        max(v.source) as source, (array_agg(v.path order by v.created_at desc))[1:5] as paths
      from page_visits v where v.created_at >= today - interval '6 days'
      group by v.visitor order by max(v.created_at) desc limit 60) t));
end $$;
revoke execute on function public.admin_visits() from public, anon;
grant execute on function public.admin_visits() to authenticated;
