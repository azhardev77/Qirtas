import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { COMMENT_STATUSES } from '@/lib/file-validation';
import { createAdminClient } from '@/lib/supabase/admin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const statusFilterSchema = z
  .enum([...COMMENT_STATUSES, 'all'])
  .default('pending');

export async function GET(request: Request) {
  const auth = await requireAdminAal2();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const rawStatus =
    new URL(request.url).searchParams.get('status') ?? 'pending';
  const parsed = statusFilterSchema.safeParse(rawStatus);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_status' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const admin = createAdminClient();
  let query = admin
    .from('post_comments')
    .select(
      'id, post_id, display_name, body, status, created_at, moderated_at, planner_posts (title, slug, post_date)',
    )
    .order('created_at', { ascending: parsed.data === 'pending' })
    .limit(100);

  if (parsed.data !== 'all') {
    query = query.eq('status', parsed.data);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: 'db_error' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: true, comments: data },
    { headers: NO_STORE_HEADERS },
  );
}
