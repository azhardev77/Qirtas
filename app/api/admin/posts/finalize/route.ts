import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { getTodayIST, isValidIsoDate } from '@/lib/dates';
import {
  MAX_COVER_IMAGE_BYTES,
  POST_CATEGORIES,
  checkAllowedExtension,
  detectImageType,
  isPdfMagicBytes,
  sanitizeOriginalFilename,
  slugifyTitle,
  validatePostFile,
} from '@/lib/file-validation';
import { assertSameOrigin } from '@/lib/origin';
import {
  deletePostFile,
  inspectPostObjectStream,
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

function extensionsMatch(keyExt: string, expectedExt: string): boolean {
  if (keyExt === expectedExt) return true;
  return (
    (keyExt === 'jpg' && expectedExt === 'jpeg') ||
    (keyExt === 'jpeg' && expectedExt === 'jpg')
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

  const { storageKey, coverStorageKey, postDate } = parsed.data;
  const [year, month, day] = postDate.split('-');
  const expectedPrefix = `posts/${year}/${month}/${day}/`;

  if (
    !isValidPostStorageKey(storageKey) ||
    !storageKey.startsWith(expectedPrefix)
  ) {
    return NextResponse.json(
      { error: 'invalid_storage_key' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  if (
    coverStorageKey &&
    (!isValidPostStorageKey(coverStorageKey) ||
      !coverStorageKey.startsWith(expectedPrefix))
  ) {
    return NextResponse.json(
      { error: 'invalid_cover_storage_key' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const cleanup = async () => {
    await deletePostFile(storageKey).catch(() => {});
    if (coverStorageKey) await deletePostFile(coverStorageKey).catch(() => {});
  };

  // Validate expected extension before contacting Supabase Storage
  const extCheck = checkAllowedExtension(parsed.data.originalFilename);
  const keyExt = storageKey
    .slice(storageKey.lastIndexOf('.') + 1)
    .toLowerCase();
  if (!extCheck.ok || !extensionsMatch(keyExt, extCheck.ext)) {
    await cleanup();
    return NextResponse.json(
      {
        error: extCheck.ok ? 'extension_mismatch' : extCheck.error,
        details: extCheck.ok
          ? 'Storage key extension does not match filename extension.'
          : extCheck.message,
      },
      {
        status: extCheck.ok ? 400 : extCheck.status,
        headers: NO_STORE_HEADERS,
      },
    );
  }

  if (coverStorageKey) {
    const coverExt = coverStorageKey
      .slice(coverStorageKey.lastIndexOf('.') + 1)
      .toLowerCase();
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(coverExt)) {
      await cleanup();
      return NextResponse.json(
        { error: 'invalid_cover_ext' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  }

  try {
    const isTextOrCsv =
      extCheck.contentFormat === 'text' || extCheck.contentFormat === 'csv';
    const inspected = await inspectPostObjectStream(storageKey, {
      maxBytes: extCheck.maxBytes,
      collectFullBytes: isTextOrCsv,
      countPdfPages: extCheck.contentFormat === 'pdf',
    });

    if (!inspected.ok) {
      if (inspected.reason !== 'missing') await cleanup();
      const status = inspected.reason === 'too_large' ? 413 : 400;
      const details =
        inspected.reason === 'too_large'
          ? `Uploaded file exceeds the ${Math.round(extCheck.maxBytes / (1024 * 1024))} MB limit.`
          : inspected.reason === 'missing'
            ? 'Uploaded file not found in storage.'
            : 'Could not read uploaded file from storage.';
      return NextResponse.json(
        { error: inspected.reason, details },
        { status, headers: NO_STORE_HEADERS },
      );
    }

    if (inspected.sizeBytes === 0) {
      await cleanup();
      return NextResponse.json(
        { error: 'empty_file', details: 'The uploaded file is empty.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    // Stream-verified validation (constant ~64 KB RAM for PDFs & images; full UTF-8/CSV parse for <=2 MB text/csv)
    let pageCount: number | null = inspected.pdfPageCount;
    if (extCheck.contentFormat === 'pdf') {
      if (!isPdfMagicBytes(inspected.headBytes)) {
        await cleanup();
        return NextResponse.json(
          {
            error: 'invalid_pdf_magic',
            details: 'File content is not a valid PDF (%PDF- header missing).',
          },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
    } else if (extCheck.contentFormat === 'image') {
      const detected = detectImageType(inspected.headBytes);
      if (!detected || !extensionsMatch(keyExt, detected.ext)) {
        await cleanup();
        return NextResponse.json(
          {
            error: 'invalid_image_magic',
            details:
              'File content does not match a valid PNG, JPEG, or WebP image.',
          },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
    } else {
      const validated = validatePostFile(
        parsed.data.originalFilename,
        inspected.fullBytes ?? new Uint8Array(0),
      );
      if (!validated.ok) {
        await cleanup();
        return NextResponse.json(
          { error: validated.error, details: validated.message },
          { status: validated.status, headers: NO_STORE_HEADERS },
        );
      }
      pageCount = validated.pageCount;
    }

    if (coverStorageKey) {
      const coverInspected = await inspectPostObjectStream(coverStorageKey, {
        maxBytes: MAX_COVER_IMAGE_BYTES,
      });
      if (
        !coverInspected.ok ||
        coverInspected.sizeBytes === 0 ||
        !detectImageType(coverInspected.headBytes)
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

    const originalFilename = sanitizeOriginalFilename(
      parsed.data.originalFilename,
    );
    const baseSlug = slugifyTitle(parsed.data.title);
    const slug = `${baseSlug}-${postDate.replaceAll('-', '')}-${randomBytes(3).toString('hex')}`;

    const admin = createAdminClient();
    const { data: created, error: insertErr } = await admin
      .from('planner_posts')
      .insert({
        slug,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        content_format: extCheck.contentFormat,
        post_date: postDate,
        storage_driver: 'supabase',
        storage_key: storageKey,
        cover_storage_key: coverStorageKey ?? null,
        original_filename: originalFilename,
        file_size_bytes: inspected.sizeBytes,
        page_count: pageCount,
        sha256_hex: inspected.sha256Hex,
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
