-- Fix claim_retry_deliveries: materialize the LIMIT + FOR UPDATE SKIP LOCKED selection
-- in a CTE so PostgreSQL cannot re-execute it per outer row via Nested Loop Semi Join.

create or replace function public.claim_retry_deliveries(p_limit integer default 10)
returns setof public.email_deliveries
language sql
security definer
set search_path = ''
as $$
  with picked as materialized (
    select q.id
    from public.email_deliveries as q
    where (
        (
          q.status in ('queued', 'failed')
          and (q.next_retry_at is null or q.next_retry_at <= pg_catalog.now())
        )
        or (
          q.status = 'sending'
          and q.updated_at < pg_catalog.now() - interval '5 minutes'
        )
      )
      and q.attempts < q.max_attempts
    order by q.next_retry_at asc nulls first, q.created_at asc
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
    for update skip locked
  )
  update public.email_deliveries as ed
  set
    status = 'sending',
    attempts = ed.attempts + 1,
    updated_at = pg_catalog.now()
  from picked
  where ed.id = picked.id
  returning ed.*;
$$;

revoke all on function public.claim_retry_deliveries(integer) from public, anon, authenticated;
grant execute on function public.claim_retry_deliveries(integer) to service_role;
