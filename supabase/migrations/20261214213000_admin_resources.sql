-- Admin can add, edit and hide resources, and turn a user suggestion into one.
create or replace function public.admin_resources(p_q text default '')
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return jsonb_build_object(
    'suggestions', (select coalesce(jsonb_agg(s order by s.created_at desc), '[]') from (
      select id, type, url, description, user_name, created_at from resource_suggestions where status = 'new') s),
    'rows', (select coalesce(jsonb_agg(r order by r.created_at desc, r.title), '[]') from (
      select id, type, title, author, description, fields, language, price, url, is_active, created_at
      from resources
      where coalesce(p_q, '') = ''
        or position(lower(p_q) in lower(title)) > 0
        or position(lower(p_q) in lower(url)) > 0
      order by created_at desc, title limit 30) r));
end $$;

create or replace function public.admin_save_resource(
  p_id uuid, p_type text, p_title text, p_author text, p_description text,
  p_fields text[], p_language text, p_price text, p_url text, p_suggestion uuid default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform admin_guard();
  if length(trim(coalesce(p_title, ''))) < 2 then raise exception 'Write a title'; end if;
  if trim(coalesce(p_url, '')) !~* '^https?://[^\s]+$' then raise exception 'The link must start with http:// or https://'; end if;
  if exists (select 1 from resources where url = trim(p_url) and id is distinct from p_id) then
    raise exception 'This link is already in the resources';
  end if;
  if p_id is null then
    insert into resources (type, title, author, description, fields, language, price, url, source)
    values (p_type, trim(p_title), nullif(trim(p_author), ''), nullif(trim(p_description), ''),
      coalesce(p_fields, '{}'), p_language, p_price, trim(p_url), 'admin')
    returning id into v_id;
  else
    update resources set type = p_type, title = trim(p_title), author = nullif(trim(p_author), ''),
      description = nullif(trim(p_description), ''), fields = coalesce(p_fields, '{}'),
      language = p_language, price = p_price, url = trim(p_url)
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Resource not found'; end if;
  end if;
  if p_suggestion is not null then
    update resource_suggestions set status = 'approved' where id = p_suggestion;
    delete from admin_report_state where kind = 'resource' and ref = p_suggestion::text;
  end if;
  perform admin_log('save_resource', jsonb_build_object('id', v_id, 'url', trim(p_url)));
  return v_id;
end $$;

create or replace function public.admin_set_resource(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  update resources set is_active = p_active where id = p_id;
  perform admin_log('set_resource', jsonb_build_object('id', p_id, 'active', p_active));
end $$;

create or replace function public.admin_reject_suggestion(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  update resource_suggestions set status = 'rejected' where id = p_id;
  delete from admin_report_state where kind = 'resource' and ref = p_id::text;
  perform admin_log('reject_suggestion', jsonb_build_object('id', p_id));
end $$;

revoke all on function public.admin_resources(text),
  public.admin_save_resource(uuid, text, text, text, text, text[], text, text, text, uuid),
  public.admin_set_resource(uuid, boolean), public.admin_reject_suggestion(uuid) from public, anon;
grant execute on function public.admin_resources(text),
  public.admin_save_resource(uuid, text, text, text, text, text[], text, text, text, uuid),
  public.admin_set_resource(uuid, boolean), public.admin_reject_suggestion(uuid) to authenticated;
