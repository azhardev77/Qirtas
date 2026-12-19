import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { getTodayIST, isValidIsoDate } from '@/lib/dates';
import { assertSameOrigin } from '@/lib/origin';
import {
  MAX_COVER_IMAGE_BYTES,
  POST_CATEGORIES,
  detectImageType,
  sanitizeOriginalFilename,
  slugifyTitle,
  validatePostFile,
} from '@/lib/file-validation';
import {
  deletePostFile,
  savePostFile,
  type SavePostFileResult,
} from '@/lib/storage';
import { createAdminClient } from '@/lib/supabase/admin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const createFieldsSchema = z.object({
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

export async function GET() {
  const auth = await requireAdminAal2();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('planner_posts')
    .select(
      'id, slug, title, description, category, content_format, post_date, storage_driver, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, status, likes_count, comments_count, published_at, created_at, updated_at',
    )
    .order('post_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json(
      { error: 'db_error' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: true, posts: data },
    { headers: NO_STORE_HEADERS },
  );
}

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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'invalid_multipart' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = createFieldsSchema.safeParse({
    title: formData.get('title'),
    description: formData.get('description') ?? '',
    category: formData.get('category'),
    postDate: formData.get('postDate') ?? undefined,
    status: formData.get('status') ?? 'draft',
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_fields', details: z.prettifyError(parsed.error) },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  // Accept "file" (multi-format) or legacy "pdf" field name
  const uploadedEntry = formData.get('file') ?? formData.get('pdf');
  if (!(uploadedEntry instanceof File) || uploadedEntry.size === 0) {
    return NextResponse.json(
      { error: 'file_required', details: 'Please select a file to upload.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const fileBytes = new Uint8Array(await uploadedEntry.arrayBuffer());
  const validated = validatePostFile(uploadedEntry.name, fileBytes);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error, details: validated.message },
      { status: validated.status, headers: NO_STORE_HEADERS },
    );
  }

  let coverBytes: Uint8Array | null = null;
  let coverMeta: ReturnType<typeof detectImageType> = null;
  const coverEntry = formData.get('cover');
  if (coverEntry instanceof File && coverEntry.size > 0) {
    if (coverEntry.size > MAX_COVER_IMAGE_BYTES) {
      return NextResponse.json(
        {
          error: 'cover_too_large',
          details: 'Cover image must be 3 MB or smaller.',
        },
        { status: 413, headers: NO_STORE_HEADERS },
      );
    }
    coverBytes = new Uint8Array(await coverEntry.arrayBuffer());
    coverMeta = detectImageType(coverBytes);
    if (!coverMeta) {
      return NextResponse.json(
        {
          error: 'invalid_cover_magic',
          details: 'Cover thumbnail must be a valid PNG, JPEG, or WebP image.',
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  }

  const sha256Hex = createHash('sha256').update(fileBytes).digest('hex');
  const originalFilename = sanitizeOriginalFilename(uploadedEntry.name);
  const baseSlug = slugifyTitle(parsed.data.title);
  const slug = `${baseSlug}-${parsed.data.postDate.replaceAll('-', '')}-${randomBytes(3).toString('hex')}`;

  let savedFile: SavePostFileResult | null = null;
  let savedCover: SavePostFileResult | null = null;

  try {
    savedFile = await savePostFile({
      postDate: parsed.data.postDate,
      fileBytes,
      ext: validated.ext,
      contentType: validated.contentType,
    });

    if (coverBytes && coverMeta) {
      savedCover = await savePostFile({
        postDate: parsed.data.postDate,
        fileBytes: coverBytes,
        ext: coverMeta.ext,
        contentType: coverMeta.contentType,
      });
    }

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
        storage_driver: savedFile.storageDriver,
        storage_key: savedFile.storageKey,
        cover_storage_key: savedCover?.storageKey ?? null,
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
      if (savedFile) await deletePostFile(savedFile.storageKey);
      if (savedCover) await deletePostFile(savedCover.storageKey);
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
    if (savedFile) await deletePostFile(savedFile.storageKey).catch(() => {});
    if (savedCover) await deletePostFile(savedCover.storageKey).catch(() => {});
    return NextResponse.json(
      { error: 'upload_failed' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
