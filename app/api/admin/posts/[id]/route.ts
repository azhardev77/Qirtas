import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { isValidIsoDate } from '@/lib/dates';
import { assertSameOrigin } from '@/lib/origin';
import { POST_CATEGORIES, POST_STATUSES } from '@/lib/file-validation';
import { deletePostFile } from '@/lib/storage';
import { createAdminClient } from '@/lib/supabase/admin';
import type { TablesUpdate } from '@/lib/supabase/database.types';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const uuidSchema = z.uuid();

const patchSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().max(1000).optional(),
    category: z.enum(POST_CATEGORIES).optional(),
    postDate: z
      .string()
      .trim()
      .refine((v) => isValidIsoDate(v), {
        message: 'Invalid calendar date (YYYY-MM-DD).',
      })
      .optional(),
    status: z.enum(POST_STATUSES).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field is required.',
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

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_fields' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const updatePayload: TablesUpdate<'planner_posts'> = {};
  if (parsed.data.title !== undefined) updatePayload.title = parsed.data.title;
  if (parsed.data.description !== undefined) {
    updatePayload.description = parsed.data.description;
  }
  if (parsed.data.category !== undefined) {
    updatePayload.category = parsed.data.category;
  }
  if (parsed.data.postDate !== undefined) {
    updatePayload.post_date = parsed.data.postDate;
  }
  if (parsed.data.status !== undefined) {
    updatePayload.status = parsed.data.status;
    if (parsed.data.status === 'published') {
      updatePayload.published_at = new Date().toISOString();
    }
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('planner_posts')
    .update(updatePayload)
    .eq('id', id)
    .select(
      'id, slug, title, description, category, post_date, storage_driver, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, status, likes_count, comments_count, published_at, created_at, updated_at',
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: 'db_error' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
  if (!data) {
    return NextResponse.json(
      { error: 'not_found' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: true, post: data },
    { headers: NO_STORE_HEADERS },
  );
}

export async function DELETE(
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

  const admin = createAdminClient();
  const { data: deleted, error } = await admin
    .from('planner_posts')
    .delete()
    .eq('id', id)
    .select('storage_key, cover_storage_key')
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: 'db_error' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  await deletePostFile(deleted.storage_key).catch(() => {});
  if (deleted.cover_storage_key) {
    await deletePostFile(deleted.cover_storage_key).catch(() => {});
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
