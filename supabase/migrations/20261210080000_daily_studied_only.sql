-- Daily tasks only come from topics (stages) the user has studied (at least half of the lessons done).
-- Order: new task first, then the nearest level, then the one seen longest ago. Never another field, never an unstudied topic.
create or replace function public.dc_pick(p_user uuid, p_diff int, p_fields text[], p_skip uuid[] default '{}', p_repeat boolean default true)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  select b.id into v_id
    from public.challenge_bank b
   where b.active
     and not (b.id = any(p_skip))
     and (b.field is null or b.field = any(p_fields) or cardinality(p_fields) = 0)
     and (b.stage_id is null or exists (
           select 1 from (
             select count(*) as total, count(*) filter (where up.status = 'completed') as done
               from public.lessons l
               left join public.user_progress up on up.lesson_id = l.id and up.user_id = p_user
              where l.stage_id = b.stage_id) q
            where q.total > 0 and q.done * 2 >= q.total))
     and (p_repeat or b.difficulty = p_diff)
     and (p_repeat or not exists (select 1 from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id))
     and (p_repeat or not exists (select 1 from public.challenge_skips k where k.user_id = p_user and k.challenge_id = b.id))
   order by
     (exists (select 1 from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id)
      or exists (select 1 from public.challenge_skips k where k.user_id = p_user and k.challenge_id = b.id)),
     abs(b.difficulty - p_diff),
     (select max(s.assigned_at) from public.challenge_sets s where s.user_id = p_user and s.challenge_id = b.id) nulls first,
     random()
   limit 1;
  return v_id;
end $$;
revoke all on function public.dc_pick(uuid, int, text[], uuid[], boolean) from public, anon, authenticated;
