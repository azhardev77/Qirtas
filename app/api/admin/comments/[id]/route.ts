import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { assertSameOrigin } from '@/lib/origin';
import { createAdminClient } from '@/lib/supabase/admin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const uuidSchema = z.uuid();
const moderateSchema = z.object({
  status: z.enum(['approved', 'rejected', 'hidden']),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) {
    return NextResponse.json(
      { error: origin.error },
      { status: origin.status, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await requireAdminAal2();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: 'invalid_id' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = moderateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_status' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc('moderate_post_comment', {
    p_comment_id: id,
    p_new_status: parsed.data.status,
    p_admin_id: auth.userId,
  });

  if (error) {
    return NextResponse.json(
      { error: 'db_error' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const updated = Array.isArray(rows) ? rows[0] : undefined;
  if (!updated) {
    return NextResponse.json(
      { error: 'not_found' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      comment: {
        id: updated.id,
        post_id: updated.post_id,
        status: updated.status,
        moderated_at: updated.moderated_at,
      },
    },
    { headers: NO_STORE_HEADERS },
  );
}
