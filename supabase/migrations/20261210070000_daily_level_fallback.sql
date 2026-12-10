-- If a level has no task in the user's field, use the nearest level of the same field so the user still gets 3 tasks.
create or replace function public.dc_pick(p_user uuid, p_diff int, p_fields text[], p_skip uuid[] default '{}', p_repeat boolean default true)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  select b.id into v_id from public.challenge_bank b
   where b.active and b.difficulty = p_diff
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields))
     and (b.stage_id is null or exists (
           select 1 from (
             select count(*) as total, count(*) filter (where up.status = 'completed') as done
               from public.lessons l
               left join public.user_progress up on up.lesson_id = l.id and up.user_id = p_user
              where l.stage_id = b.stage_id) q
            where q.total > 0 and q.done * 2 >= q.total))
     and not exists (select 1 from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id)
     and not exists (select 1 from public.challenge_skips k where k.user_id = p_user and k.challenge_id = b.id)
   order by random() limit 1;
  if v_id is not null then return v_id; end if;

  select b.id into v_id from public.challenge_bank b
   where b.active and b.difficulty = p_diff
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields) or cardinality(p_fields) = 0)
     and not exists (select 1 from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id)
     and not exists (select 1 from public.challenge_skips k where k.user_id = p_user and k.challenge_id = b.id)
   order by random() limit 1;
  if v_id is not null or not p_repeat then return v_id; end if;

  select b.id into v_id from public.challenge_bank b
   where b.active and b.difficulty = p_diff
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields) or cardinality(p_fields) = 0)
   order by (select max(s.assigned_at) from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id) nulls first, random()
   limit 1;
  if v_id is not null or not p_repeat then return v_id; end if;

  -- 4) this level is empty in the user's field: take the nearest level of the same field
  select b.id into v_id from public.challenge_bank b
   where b.active and not (b.id = any(p_skip))
     and b.field = any(p_fields)
   order by abs(b.difficulty - p_diff),
            (select max(s.assigned_at) from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id) nulls first,
            random()
   limit 1;
  return v_id;
end $$;
revoke all on function public.dc_pick(uuid, int, text[], uuid[], boolean) from public, anon, authenticated;

create or replace function public.get_daily_challenges()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tz text; v_fields text[]; v_day date; d int; v_id uuid; v_today uuid[];
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  select coalesce(nullif(timezone, ''), 'UTC'), coalesce(fields, '{}') into v_tz, v_fields
    from public.profiles where id = v_me;
  v_tz := coalesce(v_tz, 'UTC');
  v_day := (now() at time zone v_tz)::date;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_me::text));

  for d in 1..3 loop
    -- an unfinished slot whose task was deleted from the bank is assigned again
    delete from public.challenge_sets
     where user_id = v_me and day = v_day and slot = d and challenge_id is null and completed_at is null;
    if not exists (select 1 from public.challenge_sets where user_id = v_me and day = v_day and slot = d) then
      select coalesce(array_agg(challenge_id), '{}') into v_today
        from public.challenge_sets where user_id = v_me and day = v_day and challenge_id is not null;
      v_id := public.dc_pick(v_me, d, v_fields, v_today, true);
      if v_id is not null then
        insert into public.challenge_sets (user_id, day, slot, challenge_id) values (v_me, v_day, d, v_id)
        on conflict do nothing;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'day', v_day,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slot', s.slot, 'id', b.id, 'difficulty', b.difficulty, 'title', b.title,
               'field', b.field, 'step', b.step, 'done', s.completed_at is not null,
               'xp', (array[10, 20, 30])[b.difficulty], 'coins', (array[5, 10, 15])[b.difficulty]
             ) order by s.slot)
        from public.challenge_sets s join public.challenge_bank b on b.id = s.challenge_id
       where s.user_id = v_me and s.day = v_day and s.slot between 1 and 3), '[]'::jsonb),
    'bonus_done', exists (select 1 from public.challenge_sets where user_id = v_me and day = v_day and slot = 0 and completed_at is not null),
    'bonus_xp', 20, 'bonus_coins', 10,
    'coins_total', public.dc_coins(v_me),
    'skips_today', (select count(*) from public.challenge_skips where user_id = v_me and day = v_day),
    'skip_cost', 10
  );
end $$;
revoke all on function public.get_daily_challenges() from public, anon;
grant execute on function public.get_daily_challenges() to authenticated;
