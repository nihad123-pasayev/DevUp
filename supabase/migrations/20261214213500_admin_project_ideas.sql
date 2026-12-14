-- Admin can add, edit and delete project ideas.
create or replace function public.admin_ideas(p_q text default '')
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform admin_guard();
  return (select coalesce(jsonb_agg(r order by r.created_at desc, r.title), '[]') from (
    select id, title, field, level, summary, features, bonus, source_url, created_at
    from project_ideas
    where coalesce(p_q, '') = '' or position(lower(p_q) in lower(title)) > 0
    order by created_at desc, title limit 30) r);
end $$;

create or replace function public.admin_save_idea(
  p_id uuid, p_title text, p_field text, p_level text, p_summary text,
  p_features text[], p_bonus text[], p_url text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform admin_guard();
  if length(trim(coalesce(p_title, ''))) < 2 then raise exception 'Write a title'; end if;
  if length(trim(coalesce(p_summary, ''))) < 10 then raise exception 'Write a short description'; end if;
  if trim(coalesce(p_url, '')) <> '' and trim(p_url) !~* '^https?://[^\s]+$' then
    raise exception 'The link must start with http:// or https://';
  end if;
  if p_id is null then
    insert into project_ideas (slug, title, field, level, summary, features, bonus, source_url)
    values (trim(both '-' from regexp_replace(lower(trim(p_title)), '[^a-z0-9]+', '-', 'g')) || '-' || left(gen_random_uuid()::text, 8),
      trim(p_title), p_field, p_level, trim(p_summary), coalesce(p_features, '{}'), coalesce(p_bonus, '{}'),
      nullif(trim(p_url), ''))
    returning id into v_id;
  else
    update project_ideas set title = trim(p_title), field = p_field, level = p_level, summary = trim(p_summary),
      features = coalesce(p_features, '{}'), bonus = coalesce(p_bonus, '{}'), source_url = nullif(trim(p_url), '')
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Idea not found'; end if;
  end if;
  perform admin_log('save_idea', jsonb_build_object('id', v_id, 'title', trim(p_title)));
  return v_id;
end $$;

create or replace function public.admin_delete_idea(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_old jsonb;
begin
  perform admin_guard();
  delete from saved_items where item_type = 'idea' and item_id::text = p_id::text;
  delete from project_ideas i where i.id = p_id returning to_jsonb(i) into v_old;
  -- the whole row is kept in the log so a mistake can be undone
  perform admin_log('delete_idea', v_old);
end $$;

revoke all on function public.admin_ideas(text),
  public.admin_save_idea(uuid, text, text, text, text, text[], text[], text),
  public.admin_delete_idea(uuid) from public, anon;
grant execute on function public.admin_ideas(text),
  public.admin_save_idea(uuid, text, text, text, text, text[], text[], text),
  public.admin_delete_idea(uuid) to authenticated;
