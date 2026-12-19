import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAal2 } from '@/lib/admin-auth';
import { getTodayIST, isValidIsoDate } from '@/lib/dates';
import {
  MAX_COVER_IMAGE_BYTES,
  checkAllowedExtension,
} from '@/lib/file-validation';
import { assertSameOrigin } from '@/lib/origin';
import { createAdminUploadTarget } from '@/lib/storage';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const requestSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  fileSizeBytes: z.number().int().positive(),
  isCover: z.boolean().optional(),
  postDate: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : getTodayIST()))
    .refine((v) => isValidIsoDate(v), {
      message: 'Invalid calendar date (expected YYYY-MM-DD).',
    }),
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

  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input', details: z.prettifyError(parsed.error) },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const extCheck = checkAllowedExtension(parsed.data.filename);
  if (!extCheck.ok) {
    return NextResponse.json(
      { error: extCheck.error, details: extCheck.message },
      { status: extCheck.status, headers: NO_STORE_HEADERS },
    );
  }

  if (parsed.data.isCover) {
    if (extCheck.contentFormat !== 'image') {
      return NextResponse.json(
        {
          error: 'invalid_cover_ext',
          details: 'Cover thumbnail must be PNG, JPEG, or WebP.',
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (parsed.data.fileSizeBytes > MAX_COVER_IMAGE_BYTES) {
      return NextResponse.json(
        {
          error: 'cover_too_large',
          details: 'Cover thumbnail must be 3 MB or smaller.',
        },
        { status: 413, headers: NO_STORE_HEADERS },
      );
    }
  } else if (parsed.data.fileSizeBytes > extCheck.maxBytes) {
    const mb = Math.round(extCheck.maxBytes / (1024 * 1024));
    return NextResponse.json(
      {
        error: 'file_too_large',
        details: `Selected file exceeds the ${mb} MB limit.`,
      },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const target = await createAdminUploadTarget({
      postDate: parsed.data.postDate,
      ext: extCheck.ext,
    });
    return NextResponse.json(
      {
        ok: true,
        ...target,
        contentFormat: extCheck.contentFormat,
        contentType: extCheck.contentType,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: 'upload_target_failed',
        details:
          err instanceof Error
            ? err.message
            : 'Could not prepare upload target.',
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
