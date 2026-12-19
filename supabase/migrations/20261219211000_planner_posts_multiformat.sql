-- Checkpoint 6P.2: Support multi-format planner posts (pdf, image, text, csv) and supabase storage driver

alter table public.planner_posts
  add column content_format text not null default 'pdf';

update public.planner_posts
set content_format = 'pdf'
where content_format is null;

alter table public.planner_posts
  add constraint planner_posts_content_format_check
  check (content_format in ('pdf', 'image', 'text', 'csv'));

-- Drop inline check constraints on storage_driver and storage_key safely by definition match
do $$
declare
  rec record;
begin
  for rec in
    select conname
    from pg_constraint
    where conrelid = 'public.planner_posts'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%storage_driver%'
        or pg_get_constraintdef(oid) ilike '%storage_key%'
      )
      and pg_get_constraintdef(oid) not ilike '%cover_storage_key%'
  loop
    execute format('alter table public.planner_posts drop constraint %I', rec.conname);
  end loop;
end $$;

alter table public.planner_posts
  add constraint planner_posts_storage_driver_check
  check (storage_driver in ('local', 'r2', 'supabase'));

alter table public.planner_posts
  add constraint planner_posts_storage_key_check
  check (
    storage_key ~ '^posts/[0-9]{4}/[0-9]{2}/[0-9]{2}/[a-z0-9._-]+\.(pdf|png|jpg|jpeg|webp|txt|md|csv)$'
  );
