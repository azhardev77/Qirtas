-- Checkpoint 5B.1: Private contact/feedback messages (deny-by-default RLS)

create table public.feedback_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  email text check (
    email is null
    or (email = lower(btrim(email)) and char_length(email) <= 254)
  ),
  topic text not null check (
    topic in ('feedback', 'content_correction', 'bug', 'dua_request', 'other')
  ),
  message text not null check (char_length(btrim(message)) between 5 and 2000),
  visitor_hash char(64) not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'new' check (
    status in ('new', 'read', 'archived')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index feedback_messages_status_idx
  on public.feedback_messages (status, created_at desc);

create trigger feedback_messages_set_updated_at
  before update on public.feedback_messages
  for each row
  execute function public.set_updated_at();

alter table public.feedback_messages enable row level security;

revoke all on table public.feedback_messages from public, anon, authenticated;
grant select, insert, update, delete on table public.feedback_messages to service_role;
