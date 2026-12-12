-- Step 2: run only after the site with grade_exam() is deployed.
-- Exam answers leave lesson_content; the client can no longer mark an exam passed.
create or replace function public.exam_hide_answers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from lessons where id = new.lesson_id and kind = 'exam')
     and jsonb_typeof(new.quiz) = 'array' and jsonb_array_length(new.quiz) > 0
     and (new.quiz->0 ? 'answer' or new.quiz->0 ? 'answers') then
    insert into exam_bank (lesson_id, quiz) values (new.lesson_id, new.quiz)
    on conflict (lesson_id) do update set quiz = excluded.quiz;
    new.quiz := (select jsonb_agg((q - 'answer' - 'answers' - 'why') ||
        case when coalesce((q->>'multi')::boolean, false)
          then jsonb_build_object('pick', jsonb_array_length(q->'answers')) else '{}'::jsonb end order by n)
      from jsonb_array_elements(new.quiz) with ordinality t(q, n));
  end if;
  return new;
end $$;
revoke all on function public.exam_hide_answers() from public, anon, authenticated;
drop trigger if exists exam_hide_answers on public.lesson_content;
create trigger exam_hide_answers before insert or update on public.lesson_content
  for each row execute function public.exam_hide_answers();

update public.lesson_content c set quiz = c.quiz
from public.lessons l where l.id = c.lesson_id and l.kind = 'exam';

drop policy if exists "no client exam pass (insert)" on public.user_progress;
create policy "no client exam pass (insert)" on public.user_progress as restrictive for insert to anon, authenticated
  with check (status is distinct from 'completed'
    or not exists (select 1 from public.lessons l where l.id = lesson_id and l.kind = 'exam'));
drop policy if exists "no client exam pass (update)" on public.user_progress;
create policy "no client exam pass (update)" on public.user_progress as restrictive for update to anon, authenticated
  using (true)
  with check (status is distinct from 'completed'
    or not exists (select 1 from public.lessons l where l.id = lesson_id and l.kind = 'exam'));

-- record_score is for unit quizzes only; exam scores come from grade_exam()
create or replace function public.record_score(p_lesson uuid, p_percent int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not mfa_ok() then raise exception 'You must be signed in' using errcode = '28000'; end if;
  if p_percent is null or p_percent < 0 or p_percent > 100
     or not exists (select 1 from lessons where id = p_lesson and kind = 'quiz') then
    raise exception 'Bad score';
  end if;
  insert into lesson_scores(user_id, lesson_id, first_percent, best_percent)
  values (auth.uid(), p_lesson, p_percent, p_percent)
  on conflict (user_id, lesson_id) do update set best_percent = greatest(lesson_scores.best_percent, excluded.best_percent);
end $$;
