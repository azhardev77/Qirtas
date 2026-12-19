import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const statusFilterSchema = z
  .enum(['new', 'read', 'archived', 'all'])
  .default('new');

export async function GET(request: Request) {
  const auth = await requireAdminAal2();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const rawStatus = new URL(request.url).searchParams.get('status') ?? 'new';
  const parsed = statusFilterSchema.safeParse(rawStatus);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_status' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const admin = createAdminClient();
  let query = admin
    .from('feedback_messages')
    .select('id, name, email, topic, message, status, created_at, updated_at')
    .order('created_at', { ascending: false })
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
    { ok: true, messages: data },
    { headers: NO_STORE_HEADERS },
  );
}
