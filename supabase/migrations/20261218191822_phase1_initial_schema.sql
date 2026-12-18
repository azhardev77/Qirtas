-- Phase 1: Free-only schema (no payments, no checkout/orders/customers, no planner_progress yet)

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.set_updated_at() to service_role;

-- 1. public.leads
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  status text not null default 'active',
  marketing_consent boolean not null default false,
  consent_source text,
  consent_version text,
  consented_at timestamptz,
  unsubscribed_at timestamptz,
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leads_email_unique unique (email),
  constraint leads_email_normalized_chk check (
    email = lower(btrim(email))
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint leads_status_chk check (
    status in ('active', 'unsubscribed', 'bounced', 'complained')
  )
);

create trigger leads_set_updated_at
  before update on public.leads
  for each row
  execute function public.set_updated_at();

-- 2. public.download_tokens
create table public.download_tokens (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  token_hash char(64) not null,
  asset_key text not null,
  download_count integer not null default 0,
  max_downloads integer not null default 5,
  expires_at timestamptz not null,
  last_downloaded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint download_tokens_token_hash_unique unique (token_hash),
  constraint download_tokens_token_hash_sha256_chk check (
    token_hash ~ '^[0-9a-f]{64}$'
  ),
  constraint download_tokens_asset_key_nonempty_chk check (
    btrim(asset_key) <> ''
  ),
  constraint download_tokens_max_downloads_positive_chk check (
    max_downloads > 0
  ),
  constraint download_tokens_count_bounds_chk check (
    download_count >= 0 and download_count <= max_downloads
  )
);

create index download_tokens_lead_id_idx
  on public.download_tokens (lead_id);

create index download_tokens_expires_at_idx
  on public.download_tokens (expires_at);

-- 3. public.email_deliveries
create table public.email_deliveries (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  idempotency_key text not null,
  provider_message_id text,
  template text not null,
  status text not null default 'queued',
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  next_retry_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_deliveries_idempotency_key_unique unique (idempotency_key),
  constraint email_deliveries_provider_message_id_unique unique (provider_message_id),
  constraint email_deliveries_idempotency_key_nonempty_chk check (
    btrim(idempotency_key) <> ''
  ),
  constraint email_deliveries_template_nonempty_chk check (
    btrim(template) <> ''
  ),
  constraint email_deliveries_status_chk check (
    status in ('queued', 'sending', 'sent', 'delivered', 'failed', 'bounced', 'complained')
  ),
  constraint email_deliveries_attempts_bounds_chk check (
    attempts >= 0 and max_attempts > 0 and attempts <= max_attempts
  )
);

create index email_deliveries_lead_id_idx
  on public.email_deliveries (lead_id);

create index email_deliveries_retry_idx
  on public.email_deliveries (status, next_retry_at)
  where status in ('queued', 'failed');

create trigger email_deliveries_set_updated_at
  before update on public.email_deliveries
  for each row
  execute function public.set_updated_at();

-- 4. public.webhook_events
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint webhook_events_provider_event_id_unique unique (provider, event_id),
  constraint webhook_events_provider_nonempty_chk check (btrim(provider) <> ''),
  constraint webhook_events_event_id_nonempty_chk check (btrim(event_id) <> ''),
  constraint webhook_events_event_type_nonempty_chk check (btrim(event_type) <> '')
);

create index webhook_events_unprocessed_idx
  on public.webhook_events (created_at)
  where processed_at is null;

-- 5. public.admin_users
create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'admin',
  created_at timestamptz not null default now(),
  constraint admin_users_role_chk check (role = 'admin')
);

-- Atomic download token consumption RPC (service_role only)
create or replace function public.consume_download_token(p_token_hash text)
returns table (
  id uuid,
  lead_id uuid,
  asset_key text,
  download_count integer,
  max_downloads integer,
  expires_at timestamptz,
  last_downloaded_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  update public.download_tokens as dt
  set
    download_count = dt.download_count + 1,
    last_downloaded_at = pg_catalog.now()
  where pg_catalog.char_length(p_token_hash) = 64
    and p_token_hash ~ '^[0-9a-f]{64}$'
    and dt.token_hash = p_token_hash::char(64)
    and dt.download_count < dt.max_downloads
    and dt.expires_at > pg_catalog.now()
  returning
    dt.id,
    dt.lead_id,
    dt.asset_key,
    dt.download_count,
    dt.max_downloads,
    dt.expires_at,
    dt.last_downloaded_at;
$$;

revoke all on function public.consume_download_token(text) from public, anon, authenticated;
grant execute on function public.consume_download_token(text) to service_role;

-- Row Level Security: enable on every public table and deny by default
alter table public.leads enable row level security;
alter table public.download_tokens enable row level security;
alter table public.email_deliveries enable row level security;
alter table public.webhook_events enable row level security;
alter table public.admin_users enable row level security;

revoke all on table
  public.leads,
  public.download_tokens,
  public.email_deliveries,
  public.webhook_events,
  public.admin_users
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.leads,
  public.download_tokens,
  public.email_deliveries,
  public.webhook_events,
  public.admin_users
to service_role;

grant select on table public.admin_users to authenticated;

create policy admin_users_self_read_aal2
  on public.admin_users
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce((select auth.jwt())->>'aal', '') = 'aal2'
  );
