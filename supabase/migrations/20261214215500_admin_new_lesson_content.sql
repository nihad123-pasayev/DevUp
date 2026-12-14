-- The admin can write the content of a lesson that has none yet.
create or replace function public.admin_save_lesson(p_id uuid, p_theory text, p_video text, p_quiz jsonb, p_lab jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_old jsonb;
begin
  perform admin_guard();
  select to_jsonb(c) into v_old from lesson_content c where lesson_id = p_id;
  if not exists (select 1 from lessons where id = p_id) then raise exception 'Lesson not found'; end if;
  -- an empty lesson gets its row here
  insert into lesson_content (lesson_id) values (p_id) on conflict (lesson_id) do nothing;
  -- exam questions live in exam_bank, so they are not edited here
  if exists (select 1 from lessons where id = p_id and kind = 'exam') then
    update lesson_content set theory = p_theory, video_url = nullif(btrim(p_video), ''), updated_at = now() where lesson_id = p_id;
  else
    update lesson_content set theory = p_theory, video_url = nullif(btrim(p_video), ''), quiz = p_quiz, lab_data = p_lab,
      updated_at = now() where lesson_id = p_id;
  end if;
  perform admin_log('edit_lesson', jsonb_build_object('lesson', p_id, 'before', v_old));
end $$;
