-- Admin panel: every read and write goes through functions that check is_admin() and 2FA.
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid,
  action text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);
-- no name or e-mail is kept for deleted accounts
create table if not exists public.deleted_accounts (
  id bigint generated always as identity primary key,
  joined_at timestamptz,
  deleted_at timestamptz not null default now(),
  fields text[],
  completed_lessons int not null default 0
);
create table if not exists public.email_log (
  id bigint generated always as identity primary key,
  to_email text not null,
  subject text not null,
  status text not null check (status in ('sent', 'failed')),
  error text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_report_state (
  kind text not null,
  ref text not null,
  status text not null check (status in ('new', 'reviewing', 'done')),
  updated_at timestamptz not null default now(),
  primary key (kind, ref)
);
alter table public.admin_audit enable row level security;
alter table public.deleted_accounts enable row level security;
alter table public.email_log enable row level security;
alter table public.admin_report_state enable row level security;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not public.mfa_ok() then raise exception 'Two-factor code required'; end if;
  begin
    insert into deleted_accounts (joined_at, fields, completed_lessons)
    select u.created_at, p.fields,
      (select count(*) from user_progress where user_id = u.id and status = 'completed')
    from auth.users u left join profiles p on p.id = u.id where u.id = auth.uid();
  exception when others then
    null; -- the log must never stop an account deletion
  end;
  delete from auth.users where id = auth.uid();
end $$;

create or replace function public.admin_guard()
returns void language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.is_admin() and public.mfa_ok()) then raise exception 'Not allowed'; end if;
end $$;

create or replace function public.admin_log(p_action text, p_detail jsonb)
returns void language sql security definer set search_path to 'public' as $$
  insert into admin_audit (admin_id, action, detail) values (auth.uid(), p_action, p_detail);
$$;
revoke all on function public.admin_log(text, jsonb) from public, anon, authenticated;

create or replace view public.admin_people with (security_invoker = true) as
select u.id, u.email, u.created_at, u.banned_until, p.full_name, p.username, p.fields, p.onboarded,
  greatest(u.last_sign_in_at,
    (select max(updated_at) from public.study_time s where s.user_id = u.id),
    (select max(greatest(completed_at, opened_at)) from public.user_progress g where g.user_id = u.id)
  ) as last_active
from auth.users u left join public.profiles p on p.id = u.id;
revoke all on public.admin_people from public, anon, authenticated;

create or replace view public.admin_inbox_items with (security_invoker = true) as
select x.*, coalesce(s.status, x.fallback) as status, p.full_name as who
from (
  select 'lesson' as kind, r.id::text as ref, r.user_id, coalesce(l.title, 'Lesson') || ' (' || r.kind || ')' as title,
    r.message as body, null::text as link, r.created_at,
    case when r.status = 'new' then 'new' else 'done' end as fallback
  from public.lesson_reports r left join public.lessons l on l.id = r.lesson_id
  union all
  select 'vote', v.user_id::text || ':' || v.lesson_id::text, v.user_id, coalesce(l.title, 'Lesson') || ' (thumbs down)',
    coalesce(v.comment, ''), null, v.updated_at, 'new'
  from public.lesson_votes v left join public.lessons l on l.id = v.lesson_id where not v.helpful
  union all
  select 'feedback', f.id::text, f.user_id, 'Rating ' || coalesce(f.rating::text, '-') || '/5',
    concat_ws(E'\n', 'Liked: ' || nullif(f.liked, ''), 'Improve: ' || nullif(f.improve, ''), 'Feature: ' || nullif(f.feature, '')),
    null, f.created_at, 'new'
  from public.feedback f
  union all
  select 'resource', g.id::text, g.user_id, 'Suggested ' || g.type, g.description, g.url, g.created_at,
    case when g.status = 'new' then 'new' else 'done' end
  from public.resource_suggestions g
  union all
  select 'message', m.id::text, m.reporter_id, 'Reported message', concat_ws(E'\n', m.reason, '"' || m.body_snapshot || '"'),
    null, m.created_at, 'new'
  from public.message_reports m
  union all
  select 'post', o.post_id::text || ':' || o.reporter_id::text, o.reporter_id, 'Reported profile post',
    concat_ws(E'\n', o.reason, '"' || pp.caption || '"'), null, o.created_at, 'new'
  from public.profile_post_reports o left join public.profile_posts pp on pp.id = o.post_id
  union all
  select 'comment', c.id::text, c.reporter_id, 'Reported comment', concat_ws(E'\n', c.reason, '"' || c.body_snapshot || '"'),
    null, c.created_at, 'new'
  from public.profile_post_comment_reports c
) x
left join public.admin_report_state s on s.kind = x.kind and s.ref = x.ref
left join public.profiles p on p.id = x.user_id;
revoke all on public.admin_inbox_items from public, anon, authenticated;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return jsonb_build_object(
    'users', (select count(*) from admin_people),
    'new_day', (select count(*) from admin_people where created_at > now() - interval '1 day'),
    'new_week', (select count(*) from admin_people where created_at > now() - interval '7 days'),
    'new_month', (select count(*) from admin_people where created_at > now() - interval '30 days'),
    'active_day', (select count(*) from admin_people where last_active > now() - interval '1 day'),
    'active_week', (select count(*) from admin_people where last_active > now() - interval '7 days'),
    'active_month', (select count(*) from admin_people where last_active > now() - interval '30 days'),
    'inactive', (select count(*) from admin_people where coalesce(last_active, created_at) < now() - interval '7 days'),
    'left', (select count(*) from deleted_accounts),
    'certificates', (select count(*) from certificates),
    'inbox', (select count(*) from admin_inbox_items where status = 'new'),
    'has_2fa', exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified'));
end $$;

create or replace function public.admin_users(p_search text default '', p_filter text default 'all', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare q text := '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform admin_guard();
  return (
    with m as (
      select * from admin_people
      where (coalesce(full_name, '') || ' ' || coalesce(username, '') || ' ' || coalesce(email, '')) ilike q
        and case p_filter
          when 'new' then created_at > now() - interval '7 days'
          when 'inactive7' then coalesce(last_active, created_at) < now() - interval '7 days'
          when 'inactive30' then coalesce(last_active, created_at) < now() - interval '30 days'
          when 'blocked' then banned_until > now()
          else true end)
    select jsonb_build_object('total', (select count(*) from m), 'rows', coalesce((select jsonb_agg(to_jsonb(t)) from (
      select id, email, full_name, username, fields, onboarded, created_at, last_active,
        coalesce(banned_until > now(), false) as blocked
      from m order by created_at desc offset greatest(p_offset, 0) limit 50) t), '[]'::jsonb)));
end $$;

create or replace function public.admin_user(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return (
    select jsonb_build_object(
      'id', a.id, 'email', a.email, 'full_name', a.full_name, 'username', a.username, 'fields', a.fields,
      'onboarded', a.onboarded, 'created_at', a.created_at, 'last_active', a.last_active,
      'blocked', coalesce(a.banned_until > now(), false),
      'coins', dc_coins(a.id),
      'completed', (select count(*) from user_progress where user_id = a.id and status = 'completed'),
      'minutes', (select coalesce(sum(seconds), 0) / 60 from study_time where user_id = a.id),
      'exam_tries', (select count(*) from exam_tries where user_id = a.id),
      'progress', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select r.title, count(*) as done from user_progress g
        join lessons l on l.id = g.lesson_id join stages s on s.id = l.stage_id join roadmaps r on r.id = s.roadmap_id
        where g.user_id = a.id and g.status = 'completed' group by r.title order by 2 desc) t),
      'certificates', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select c.code, r.title, c.issued_at, c.recipient_name from certificates c
        join roadmaps r on r.id = c.roadmap_id where c.user_id = a.id order by c.issued_at desc) t))
    from admin_people a where a.id = p_id);
end $$;

create or replace function public.admin_user_action(p_id uuid, p_action text, p_value text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_amount int;
begin
  perform admin_guard();
  if not exists (select 1 from auth.users where id = p_id) then raise exception 'User not found'; end if;
  if p_action = 'block' then
    if p_id = auth.uid() then raise exception 'You cannot block yourself'; end if;
    update auth.users set banned_until = now() + interval '100 years' where id = p_id;
    delete from auth.sessions where user_id = p_id;
  elsif p_action = 'unblock' then
    update auth.users set banned_until = null where id = p_id;
  elsif p_action = 'rename' then
    if char_length(btrim(coalesce(p_value, ''))) not between 2 and 80 then raise exception 'Name must be 2 to 80 characters'; end if;
    update profiles set full_name = btrim(p_value) where id = p_id;
    update certificates set recipient_name = btrim(p_value) where user_id = p_id;
  elsif p_action = 'reset_exam' then
    delete from exam_tries where user_id = p_id;
  elsif p_action = 'coins' then
    v_amount := p_value::int;
    if v_amount is null or v_amount not between 1 and 10000 then raise exception 'Amount must be 1 to 10000'; end if;
    insert into coin_spends (user_id, reason, cost) values (p_id, 'admin:' || gen_random_uuid(), -v_amount);
    insert into notifications (user_id, type, title, body, data)
    values (p_id, 'update', 'You got coins', 'DevUp added ' || v_amount || ' coins to your account.', jsonb_build_object('link', '/shop'));
  else
    raise exception 'Unknown action';
  end if;
  perform admin_log('user_' || p_action, jsonb_build_object('user', p_id, 'value', p_value));
end $$;

create or replace function public.admin_left()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select * from deleted_accounts order by deleted_at desc limit 200) t), '[]'::jsonb);
end $$;

create or replace function public.admin_inbox()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select kind, ref, user_id, who, title, body, link, created_at, status
    from admin_inbox_items order by created_at desc limit 500) t), '[]'::jsonb);
end $$;

create or replace function public.admin_set_status(p_kind text, p_ref text, p_status text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  insert into admin_report_state (kind, ref, status) values (p_kind, p_ref, p_status)
  on conflict (kind, ref) do update set status = excluded.status, updated_at = now();
  if p_kind = 'lesson' and p_status = 'done' then
    update lesson_reports set status = 'fixed' where id::text = p_ref;
  end if;
  perform admin_log('report_status', jsonb_build_object('kind', p_kind, 'ref', p_ref, 'status', p_status));
end $$;

create or replace function public.admin_posts(p_kind text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select x.id, x.user_id, p.full_name as who, x.body, x.created_at from (
      select id, user_id, concat_ws(E'\n', title, body) as body, created_at from posts where p_kind = 'question'
      union all select id, user_id, body, created_at from answers where p_kind = 'answer'
      union all select id, user_id, caption, created_at from profile_posts where p_kind = 'post'
      union all select id, user_id, body, created_at from profile_post_comments where p_kind = 'comment'
    ) x left join profiles p on p.id = x.user_id
    order by x.created_at desc limit 100) t), '[]'::jsonb);
end $$;

create or replace function public.admin_delete_post(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_row jsonb;
begin
  perform admin_guard();
  if p_kind = 'question' then delete from posts t where id = p_id returning to_jsonb(t) into v_row;
  elsif p_kind = 'answer' then delete from answers t where id = p_id returning to_jsonb(t) into v_row;
  elsif p_kind = 'post' then delete from profile_posts t where id = p_id returning to_jsonb(t) into v_row;
  elsif p_kind = 'comment' then delete from profile_post_comments t where id = p_id returning to_jsonb(t) into v_row;
  else raise exception 'Unknown kind';
  end if;
  if v_row is null then raise exception 'Not found'; end if;
  perform admin_log('delete_' || p_kind, v_row);
end $$;

create or replace function public.admin_announce(p_title text, p_body text, p_link text default null)
returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform admin_guard();
  if char_length(btrim(coalesce(p_title, ''))) < 3 or char_length(btrim(coalesce(p_body, ''))) < 3 then
    raise exception 'Write a title and a message';
  end if;
  if nullif(p_link, '') is not null and (p_link not like '/%' or p_link like '//%') then
    raise exception 'The link must be a page of the site, for example /lessons';
  end if;
  insert into notifications (user_id, type, title, body, data)
  select id, 'update', btrim(p_title), btrim(p_body),
    case when nullif(p_link, '') is null then '{}'::jsonb else jsonb_build_object('link', p_link) end
  from auth.users;
  get diagnostics n = row_count;
  perform admin_log('announce', jsonb_build_object('title', p_title, 'users', n));
  return n;
end $$;

create or replace function public.admin_mails()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select * from (
      select created_at, to_email, subject, status, error from email_log
      union all
      select c.issued_at, u.email, 'Certificate ' || c.code,
        case when c.email_sent_at is null then 'not sent' else 'sent' end, null
      from certificates c join auth.users u on u.id = c.user_id
      union all
      select g.created_at, 'team inbox', 'Resource suggestion from ' || coalesce(g.user_email, 'user'),
        case when g.email_sent_at is null then 'not sent' else 'sent' end, null
      from resource_suggestions g
    ) m order by created_at desc limit 300) t), '[]'::jsonb);
end $$;

create or replace function public.admin_tree()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return (select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'stages', (
      select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'lessons', (
          select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'kind', l.kind) order by l.position), '[]'::jsonb)
          from lessons l where l.stage_id = s.id)) order by s.position)
      from stages s where s.roadmap_id = r.id)) order by r.position)
    from roadmaps r);
end $$;

create or replace function public.admin_lesson(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return (select jsonb_build_object('title', l.title, 'kind', l.kind, 'theory', c.theory, 'video_url', c.video_url,
      'quiz', c.quiz, 'lab_data', c.lab_data, 'has_content', c.lesson_id is not null)
    from lessons l left join lesson_content c on c.lesson_id = l.id where l.id = p_id);
end $$;

create or replace function public.admin_save_lesson(p_id uuid, p_theory text, p_video text, p_quiz jsonb, p_lab jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_old jsonb;
begin
  perform admin_guard();
  select to_jsonb(c) into v_old from lesson_content c where lesson_id = p_id;
  if v_old is null then raise exception 'This lesson has no content row yet'; end if;
  -- exam questions live in exam_bank, so they are not edited here
  if exists (select 1 from lessons where id = p_id and kind = 'exam') then
    update lesson_content set theory = p_theory, video_url = nullif(btrim(p_video), ''), updated_at = now() where lesson_id = p_id;
  else
    update lesson_content set theory = p_theory, video_url = nullif(btrim(p_video), ''), quiz = p_quiz, lab_data = p_lab,
      updated_at = now() where lesson_id = p_id;
  end if;
  perform admin_log('edit_lesson', jsonb_build_object('lesson', p_id, 'before', v_old));
end $$;

create or replace function public.admin_manage()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return jsonb_build_object(
    'shop', (select coalesce(jsonb_agg(to_jsonb(s) order by s.kind, s.price), '[]'::jsonb) from shop_items s),
    'features', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from (
      select f.id, f.title, f.description, f.status, f.created_at,
        (select count(*) from feature_votes v where v.feature_id = f.id) as votes
      from feature_requests f) t));
end $$;

create or replace function public.admin_set_price(p_id text, p_price int)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  update shop_items set price = p_price where id = p_id;
  if not found then raise exception 'Item not found'; end if;
  perform admin_log('shop_price', jsonb_build_object('item', p_id, 'price', p_price));
end $$;

create or replace function public.admin_save_feature(p_id uuid, p_title text, p_desc text, p_status text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  if p_id is null then
    insert into feature_requests (title, description, status, created_by) values (btrim(p_title), p_desc, p_status, auth.uid());
  else
    update feature_requests set title = btrim(p_title), description = p_desc, status = p_status where id = p_id;
  end if;
  perform admin_log('feature', jsonb_build_object('title', p_title, 'status', p_status));
end $$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return jsonb_build_object(
    'fields', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select f as name, count(*) as n from profiles, unnest(fields) f group by f order by 2 desc) t),
    'questions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select max(title) as name, count(*) as n from saved_items where item_type = 'mistake' group by item_id order by 2 desc limit 15) t),
    'stuck', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select r.title || ': ' || l.title as name, count(*) as n from user_progress g
      join lessons l on l.id = g.lesson_id join stages s on s.id = l.stage_id join roadmaps r on r.id = s.roadmap_id
      where g.status is distinct from 'completed' and g.opened_at < now() - interval '3 days'
      group by r.title, l.title order by 2 desc limit 15) t));
end $$;

create or replace function public.admin_system()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return jsonb_build_object(
    'alerts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.updated_at desc), '[]'::jsonb) from challenge_bank_alerts a),
    'failed_mails', (select count(*) from email_log where status = 'failed'),
    'audit', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select id, action, detail - 'before' as detail, created_at from admin_audit order by id desc limit 100) t));
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and p.proname not in ('admin_log', 'admin_setup', 'admin_check_login')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
