import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { getTodayIST, isValidIsoDate } from '@/lib/dates';
import {
  MAX_COVER_IMAGE_BYTES,
  POST_CATEGORIES,
  detectImageType,
  sanitizeOriginalFilename,
  slugifyTitle,
  validatePostFile,
} from '@/lib/file-validation';
import { assertSameOrigin } from '@/lib/origin';
import {
  deletePostFile,
  downloadPostObjectBytes,
  isValidPostStorageKey,
} from '@/lib/storage';
import { createAdminClient } from '@/lib/supabase/admin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const finalizeSchema = z.object({
  storageKey: z.string().trim().min(1),
  coverStorageKey: z.string().trim().optional().nullable(),
  originalFilename: z.string().trim().min(1).max(255),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(1000).default(''),
  category: z.enum(POST_CATEGORIES),
  postDate: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : getTodayIST()))
    .refine((v) => isValidIsoDate(v), {
      message: 'Invalid calendar date (expected YYYY-MM-DD).',
    }),
  status: z.enum(['draft', 'published']).default('draft'),
});

export async function POST(request: Request) {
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = finalizeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input', details: z.prettifyError(parsed.error) },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { storageKey, coverStorageKey } = parsed.data;
  if (!isValidPostStorageKey(storageKey)) {
    return NextResponse.json(
      { error: 'invalid_storage_key' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  if (coverStorageKey && !isValidPostStorageKey(coverStorageKey)) {
    return NextResponse.json(
      { error: 'invalid_cover_storage_key' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const cleanup = async () => {
    await deletePostFile(storageKey).catch(() => {});
    if (coverStorageKey) await deletePostFile(coverStorageKey).catch(() => {});
  };

  try {
    const fileBytes = await downloadPostObjectBytes(storageKey);
    if (!fileBytes) {
      return NextResponse.json(
        {
          error: 'object_missing',
          details: 'Uploaded file not found in storage.',
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const validated = validatePostFile(parsed.data.originalFilename, fileBytes);
    const keyExt = storageKey
      .slice(storageKey.lastIndexOf('.') + 1)
      .toLowerCase();
    const imgAliasesMatch =
      (keyExt === 'jpg' && validated.ok && validated.ext === 'jpeg') ||
      (keyExt === 'jpeg' && validated.ok && validated.ext === 'jpg');
    if (!validated.ok || (validated.ext !== keyExt && !imgAliasesMatch)) {
      await cleanup();
      return NextResponse.json(
        {
          error: validated.ok ? 'extension_mismatch' : validated.error,
          details: validated.ok
            ? 'Uploaded file extension does not match verified content.'
            : validated.message,
        },
        {
          status: validated.ok ? 400 : validated.status,
          headers: NO_STORE_HEADERS,
        },
      );
    }

    if (coverStorageKey) {
      const coverBytes = await downloadPostObjectBytes(coverStorageKey);
      if (
        !coverBytes ||
        coverBytes.byteLength > MAX_COVER_IMAGE_BYTES ||
        !detectImageType(coverBytes)
      ) {
        await cleanup();
        return NextResponse.json(
          {
            error: 'invalid_cover_magic',
            details:
              'Cover thumbnail must be a valid PNG, JPEG, or WebP (max 3 MB).',
          },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
    }

    const sha256Hex = createHash('sha256').update(fileBytes).digest('hex');
    const originalFilename = sanitizeOriginalFilename(
      parsed.data.originalFilename,
    );
    const baseSlug = slugifyTitle(parsed.data.title);
    const slug = `${baseSlug}-${parsed.data.postDate.replaceAll('-', '')}-${randomBytes(3).toString('hex')}`;

    const admin = createAdminClient();
    const { data: created, error: insertErr } = await admin
      .from('planner_posts')
      .insert({
        slug,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        content_format: validated.contentFormat,
        post_date: parsed.data.postDate,
        storage_driver: 'supabase',
        storage_key: storageKey,
        cover_storage_key: coverStorageKey ?? null,
        original_filename: originalFilename,
        file_size_bytes: fileBytes.byteLength,
        page_count: validated.pageCount,
        sha256_hex: sha256Hex,
        author_credit: '@Propheticechoes',
        status: parsed.data.status,
        uploaded_by: auth.userId,
        published_at:
          parsed.data.status === 'published' ? new Date().toISOString() : null,
      })
      .select(
        'id, slug, title, description, category, content_format, post_date, storage_driver, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, status, likes_count, comments_count, published_at, created_at',
      )
      .single();

    if (insertErr || !created) {
      await cleanup();
      return NextResponse.json(
        { error: 'db_insert_failed' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, post: created },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  } catch {
    await cleanup();
    return NextResponse.json(
      { error: 'finalize_failed' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
