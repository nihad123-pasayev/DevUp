-- Final Exam is graded on the server. Step 1 (safe with the old client):
-- private copy of the questions + grading function.
create table if not exists public.exam_bank (
  lesson_id uuid primary key references public.lessons(id) on delete cascade,
  quiz jsonb not null
);
alter table public.exam_bank enable row level security;
revoke all on public.exam_bank from anon, authenticated;

insert into public.exam_bank (lesson_id, quiz)
select c.lesson_id, c.quiz from public.lesson_content c join public.lessons l on l.id = c.lesson_id
where l.kind = 'exam' and jsonb_typeof(c.quiz) = 'array' and jsonb_array_length(c.quiz) > 0
  and (c.quiz->0 ? 'answer' or c.quiz->0 ? 'answers')
on conflict (lesson_id) do update set quiz = excluded.quiz;

create table if not exists public.exam_tries (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index if not exists exam_tries_idx on public.exam_tries (user_id, lesson_id, tried_at);
alter table public.exam_tries enable row level security;
revoke all on public.exam_tries from anon, authenticated;

create or replace function public.grade_exam(p_lesson uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  bank jsonb; q jsonb; a jsonb; i int; ok boolean;
  total int; got int := 0; pct int; mark int; passed boolean; units jsonb := '{}'; u text;
begin
  if uid is null or not mfa_ok() then raise exception 'You must be signed in' using errcode = '28000'; end if;
  select b.quiz, coalesce(l.pass_score, 70) into bank, mark
    from exam_bank b join lessons l on l.id = b.lesson_id where b.lesson_id = p_lesson;
  if bank is null then raise exception 'Exam not found'; end if;
  -- limits guessing answers one by one from the score
  perform pg_advisory_xact_lock(hashtext(uid::text || p_lesson::text));
  if (select count(*) from exam_tries where user_id = uid and lesson_id = p_lesson
        and tried_at > now() - interval '24 hours') >= 5 then
    raise exception 'EXAM_LIMIT';
  end if;
  insert into exam_tries (user_id, lesson_id) values (uid, p_lesson);
  total := jsonb_array_length(bank);
  for i in 0 .. total - 1 loop
    q := bank -> i;
    a := p_answers -> (i::text);
    if coalesce((q ->> 'multi')::boolean, false) then
      ok := case when jsonb_typeof(a) = 'array'
        then (select jsonb_agg(x order by x) from jsonb_array_elements(a) x)
           = (select jsonb_agg(x order by x) from jsonb_array_elements(q -> 'answers') x)
        else false end;
    else
      ok := a = q -> 'answer';
    end if;
    ok := coalesce(ok, false);
    u := coalesce(q ->> 'unit', 'General');
    units := jsonb_set(units, array[u], jsonb_build_object(
      'total', coalesce((units -> u ->> 'total')::int, 0) + 1,
      'right', coalesce((units -> u ->> 'right')::int, 0) + ok::int), true);
    got := got + ok::int;
  end loop;
  pct := round(100.0 * got / total);
  passed := pct >= mark;
  if passed then
    insert into user_progress (user_id, lesson_id, status, completed_at)
    values (uid, p_lesson, 'completed', now())
    on conflict (user_id, lesson_id) do update set status = 'completed', completed_at = now();
  end if;
  insert into lesson_scores (user_id, lesson_id, first_percent, best_percent)
  values (uid, p_lesson, pct, pct)
  on conflict (user_id, lesson_id) do update set best_percent = greatest(lesson_scores.best_percent, excluded.best_percent);
  return jsonb_build_object('correct', got, 'pct', pct, 'passed', passed, 'units', units);
end $$;
revoke all on function public.grade_exam(uuid, jsonb) from public, anon;
grant execute on function public.grade_exam(uuid, jsonb) to authenticated;
