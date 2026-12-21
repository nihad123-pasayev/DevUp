alter table public.soc_cases add column if not exists kind text not null default 'case';
