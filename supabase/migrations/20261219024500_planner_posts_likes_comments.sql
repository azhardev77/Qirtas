-- Checkpoint 1: Dated planner posts, likes, and moderated comments (free-only, deny-by-default RLS)

-- 1. public.planner_posts
create table public.planner_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  category text not null check (
    category in ('ramadan_planner', 'tahajjud_planner', 'daily_pdf', 'guide', 'other')
  ),
  post_date date not null,
  storage_driver text not null check (storage_driver in ('local', 'r2')),
  storage_key text not null unique check (
    storage_key ~ '^posts/[0-9]{4}/[0-9]{2}/[0-9]{2}/[a-z0-9._-]+\.pdf$'
  ),
  cover_storage_key text check (
    cover_storage_key is null
    or cover_storage_key ~ '^posts/[0-9]{4}/[0-9]{2}/[0-9]{2}/[a-z0-9._-]+\.(png|jpg|jpeg|webp)$'
  ),
  original_filename text not null check (char_length(btrim(original_filename)) between 1 and 255),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 36700160),
  page_count integer check (page_count is null or page_count > 0),
  sha256_hex char(64) not null check (sha256_hex ~ '^[0-9a-f]{64}$'),
  author_credit text not null default '@Propheticechoes',
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  likes_count integer not null default 0 check (likes_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  uploaded_by uuid references public.admin_users (user_id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index planner_posts_feed_idx
  on public.planner_posts (status, post_date desc, created_at desc);

create index planner_posts_category_idx
  on public.planner_posts (category, status, post_date desc);

create trigger planner_posts_set_updated_at
  before update on public.planner_posts
  for each row
  execute function public.set_updated_at();

-- 2. public.post_likes
create table public.post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.planner_posts (id) on delete cascade,
  visitor_hash char(64) not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (post_id, visitor_hash)
);

-- 3. public.post_comments
create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.planner_posts (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  body text not null check (char_length(btrim(body)) between 2 and 600),
  visitor_hash char(64) not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (
    status in ('pending', 'approved', 'rejected', 'hidden')
  ),
  moderated_by uuid references public.admin_users (user_id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index post_comments_post_status_idx
  on public.post_comments (post_id, status, created_at desc);

create index post_comments_pending_idx
  on public.post_comments (status, created_at asc)
  where status = 'pending';

create trigger post_comments_set_updated_at
  before update on public.post_comments
  for each row
  execute function public.set_updated_at();

-- Atomic RPC: toggle_post_like (service_role only)
create or replace function public.toggle_post_like(
  p_post_id uuid,
  p_visitor_hash text
)
returns table (
  liked boolean,
  likes_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_locked_id uuid;
  v_deleted integer;
  v_liked boolean;
  v_count integer;
begin
  if p_visitor_hash is null
    or pg_catalog.char_length(p_visitor_hash) <> 64
    or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_visitor_hash' using errcode = '22023';
  end if;

  select pp.id
    into v_locked_id
  from public.planner_posts as pp
  where pp.id = p_post_id
    and pp.status = 'published'
  for update;

  if v_locked_id is null then
    return;
  end if;

  delete from public.post_likes as pl
  where pl.post_id = p_post_id
    and pl.visitor_hash = p_visitor_hash::char(64);
  get diagnostics v_deleted = row_count;

  if v_deleted > 0 then
    v_liked := false;
  else
    insert into public.post_likes (post_id, visitor_hash)
    values (p_post_id, p_visitor_hash::char(64))
    on conflict (post_id, visitor_hash) do nothing;
    v_liked := true;
  end if;

  select count(*)::integer
    into v_count
  from public.post_likes as pl
  where pl.post_id = p_post_id;

  update public.planner_posts as pp
  set likes_count = v_count
  where pp.id = p_post_id;

  return query select v_liked, v_count;
end;
$$;

revoke all on function public.toggle_post_like(uuid, text) from public, anon, authenticated;
grant execute on function public.toggle_post_like(uuid, text) to service_role;

-- Atomic RPC: moderate_post_comment (service_role only)
create or replace function public.moderate_post_comment(
  p_comment_id uuid,
  p_new_status text,
  p_admin_id uuid
)
returns setof public.post_comments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_approved_count integer;
  v_updated public.post_comments%rowtype;
begin
  if p_new_status is null or p_new_status not in ('approved', 'rejected', 'hidden') then
    raise exception 'invalid_comment_status' using errcode = '22023';
  end if;

  select pc.post_id
    into v_post_id
  from public.post_comments as pc
  where pc.id = p_comment_id;

  if v_post_id is null then
    return;
  end if;

  -- Lock parent post before mutating comment and recounting to avoid races
  perform 1
  from public.planner_posts as pp
  where pp.id = v_post_id
  for update;

  update public.post_comments as pc
  set
    status = p_new_status,
    moderated_by = p_admin_id,
    moderated_at = pg_catalog.now()
  where pc.id = p_comment_id
  returning pc.* into v_updated;

  if not found then
    return;
  end if;

  select count(*)::integer
    into v_approved_count
  from public.post_comments as pc
  where pc.post_id = v_post_id
    and pc.status = 'approved';

  update public.planner_posts as pp
  set comments_count = v_approved_count
  where pp.id = v_post_id;

  return next v_updated;
end;
$$;

revoke all on function public.moderate_post_comment(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.moderate_post_comment(uuid, text, uuid) to service_role;

-- Row Level Security: enable on all 3 new tables and deny by default
alter table public.planner_posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

revoke all on table
  public.planner_posts,
  public.post_likes,
  public.post_comments
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.planner_posts,
  public.post_likes,
  public.post_comments
to service_role;
