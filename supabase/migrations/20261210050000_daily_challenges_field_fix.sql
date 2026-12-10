-- Daily tasks: fallbacks must stay inside the user's own fields (a Web learner got Python tasks)
create or replace function public.get_daily_challenges()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tz text; v_fields text[]; v_day date; d int; v_id uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if not (select public.mfa_ok()) then raise exception 'Two-step verification required'; end if;
  select coalesce(nullif(timezone, ''), 'UTC'), coalesce(fields, '{}') into v_tz, v_fields
    from public.profiles where id = v_me;
  v_tz := coalesce(v_tz, 'UTC');
  v_day := (now() at time zone v_tz)::date;
  perform pg_advisory_xact_lock(hashtext('dc:' || v_me::text));

  for d in 1..3 loop
    if not exists (select 1 from public.challenge_sets where user_id = v_me and day = v_day and slot = d) then
      v_id := null;
      -- 1) new for this user, topic already studied
      select b.id into v_id from public.challenge_bank b
       where b.active and b.difficulty = d
         and (b.field is null or b.field = any(v_fields))
         and (b.stage_id is null or exists (
               select 1 from (
                 select count(*) as total, count(*) filter (where up.status = 'completed') as done
                   from public.lessons l
                   left join public.user_progress up on up.lesson_id = l.id and up.user_id = v_me
                  where l.stage_id = b.stage_id) q
                where q.total > 0 and q.done * 2 >= q.total))
         and not exists (select 1 from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id)
       order by random() limit 1;
      -- 2) any new one of this level
      if v_id is null then
        select b.id into v_id from public.challenge_bank b
         where b.active and b.difficulty = d
           and (b.field is null or b.field = any(v_fields) or cardinality(v_fields) = 0)
           and not exists (select 1 from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id)
         order by random() limit 1;
      end if;
      -- 3) bank used up: the one seen longest ago
      if v_id is null then
        select b.id into v_id from public.challenge_bank b
         where b.active and b.difficulty = d
           and (b.field is null or b.field = any(v_fields) or cardinality(v_fields) = 0)
         order by (select max(s.assigned_at) from public.challenge_sets s where s.user_id = v_me and s.challenge_id = b.id) nulls first, random()
         limit 1;
      end if;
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
    'coins_total', coalesce((select sum(coins) from public.challenge_sets where user_id = v_me and completed_at is not null), 0)
  );
end $$;

revoke all on function public.get_daily_challenges() from public, anon;
grant execute on function public.get_daily_challenges() to authenticated;
