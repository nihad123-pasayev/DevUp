create table if not exists public.study_time (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  seconds integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.study_time enable row level security;
revoke all on public.study_time from anon, authenticated;

create or replace function public.add_study_time(p_seconds integer)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_last timestamptz; v_add integer;
begin
  if v_uid is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('study_time:' || v_uid::text));
  v_add := least(greatest(coalesce(p_seconds, 0), 0), 60);
  select max(updated_at) into v_last from public.study_time where user_id = v_uid;
  -- never more than the real time passed, so extra tabs or repeated calls add nothing
  if v_last is not null then
    v_add := least(v_add, floor(extract(epoch from clock_timestamp() - v_last))::integer + 2);
  end if;
  if v_add <= 0 then return; end if;
  insert into public.study_time as s (user_id, seconds, updated_at)
  values (v_uid, v_add, clock_timestamp())
  on conflict (user_id, day) do update set seconds = s.seconds + excluded.seconds, updated_at = excluded.updated_at;
end $$;

create or replace function public.my_study_seconds()
returns bigint language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(seconds), 0)::bigint from public.study_time where user_id = auth.uid() and public.mfa_ok();
$$;

revoke all on function public.add_study_time(integer), public.my_study_seconds() from public, anon;
grant execute on function public.add_study_time(integer), public.my_study_seconds() to authenticated;
