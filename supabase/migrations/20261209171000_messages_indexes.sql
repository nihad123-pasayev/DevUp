-- Speeds up the per-user rate-limit checks and cascade deletes.
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create index if not exists conversations_created_by_idx on public.conversations (created_by, created_at desc);
