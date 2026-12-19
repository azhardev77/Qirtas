import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { getTodayIST, isValidIsoDate } from '@/lib/dates';
import { assertSameOrigin } from '@/lib/origin';
import {
  MAX_COVER_IMAGE_BYTES,
  MAX_POST_PDF_BYTES,
  POST_CATEGORIES,
  countPdfPages,
  detectImageType,
  isPdfMagicBytes,
  sanitizeOriginalFilename,
  slugifyTitle,
} from '@/lib/file-validation';
import { deletePostFile, savePostFile } from '@/lib/storage';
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
      'id, slug, title, description, category, post_date, storage_driver, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, status, likes_count, comments_count, published_at, created_at, updated_at',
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

  const pdfFile = formData.get('pdf');
  if (!(pdfFile instanceof File) || pdfFile.size === 0) {
    return NextResponse.json(
      { error: 'pdf_required' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (pdfFile.size > MAX_POST_PDF_BYTES) {
    return NextResponse.json(
      { error: 'pdf_too_large' },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  const pdfBytes = new Uint8Array(await pdfFile.arrayBuffer());
  if (!isPdfMagicBytes(pdfBytes)) {
    return NextResponse.json(
      { error: 'invalid_pdf_magic' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let coverBytes: Uint8Array | null = null;
  let coverMeta: ReturnType<typeof detectImageType> = null;
  const coverEntry = formData.get('cover');
  if (coverEntry instanceof File && coverEntry.size > 0) {
    if (coverEntry.size > MAX_COVER_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'cover_too_large' },
        { status: 413, headers: NO_STORE_HEADERS },
      );
    }
    coverBytes = new Uint8Array(await coverEntry.arrayBuffer());
    coverMeta = detectImageType(coverBytes);
    if (!coverMeta) {
      return NextResponse.json(
        { error: 'invalid_cover_magic' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  }

  const sha256Hex = createHash('sha256').update(pdfBytes).digest('hex');
  const pageCount = countPdfPages(pdfBytes);
  const originalFilename = sanitizeOriginalFilename(pdfFile.name);
  const baseSlug = slugifyTitle(parsed.data.title);
  const slug = `${baseSlug}-${parsed.data.postDate.replaceAll('-', '')}-${randomBytes(3).toString('hex')}`;

  let savedPdf: { storageDriver: 'local' | 'r2'; storageKey: string } | null =
    null;
  let savedCover: {
    storageDriver: 'local' | 'r2';
    storageKey: string;
  } | null = null;

  try {
    savedPdf = await savePostFile({
      postDate: parsed.data.postDate,
      fileBytes: pdfBytes,
      ext: 'pdf',
      contentType: 'application/pdf',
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
        post_date: parsed.data.postDate,
        storage_driver: savedPdf.storageDriver,
        storage_key: savedPdf.storageKey,
        cover_storage_key: savedCover?.storageKey ?? null,
        original_filename: originalFilename,
        file_size_bytes: pdfBytes.byteLength,
        page_count: pageCount,
        sha256_hex: sha256Hex,
        author_credit: '@Propheticechoes',
        status: parsed.data.status,
        uploaded_by: auth.userId,
        published_at:
          parsed.data.status === 'published' ? new Date().toISOString() : null,
      })
      .select(
        'id, slug, title, description, category, post_date, storage_driver, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, status, likes_count, comments_count, published_at, created_at',
      )
      .single();

    if (insertErr || !created) {
      if (savedPdf) await deletePostFile(savedPdf.storageKey);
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
    if (savedPdf) await deletePostFile(savedPdf.storageKey).catch(() => {});
    if (savedCover) await deletePostFile(savedCover.storageKey).catch(() => {});
    return NextResponse.json(
      { error: 'upload_failed' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
