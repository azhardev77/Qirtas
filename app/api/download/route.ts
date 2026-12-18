import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  PRESIGNED_URL_TTL_SECONDS,
  getPlannerAsset,
} from '@/lib/planner-files';
import { assertR2Configured, createPresignedDownloadUrl } from '@/lib/r2';
import { createAdminClient } from '@/lib/supabase/admin';
import { hashToken, isValidRawToken } from '@/lib/tokens';

const consumeSchema = z.object({
  token: z.string().trim().min(1),
});

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

function classifyUnavailableToken(row: {
  expires_at: string;
  download_count: number;
  max_downloads: number;
}): { status: 410; error: 'token_expired' | 'token_exhausted' } {
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { status: 410, error: 'token_expired' };
  }
  return { status: 410, error: 'token_exhausted' };
}

export async function HEAD() {
  // Never consume tokens on HEAD (protects against email link scanners).
  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
}

export async function GET(request: Request) {
  // Read-only status check: never consume tokens on GET.
  const token = new URL(request.url).searchParams.get('token')?.trim() ?? '';
  if (!isValidRawToken(token)) {
    return NextResponse.json(
      { error: 'invalid_token' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const admin = createAdminClient();
    const { data: row, error } = await admin
      .from('download_tokens')
      .select('asset_key, download_count, max_downloads, expires_at')
      .eq('token_hash', hashToken(token))
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: 'download_unavailable' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (!row) {
      return NextResponse.json(
        { error: 'invalid_token' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (
      new Date(row.expires_at).getTime() <= Date.now() ||
      row.download_count >= row.max_downloads
    ) {
      const classified = classifyUnavailableToken(row);
      return NextResponse.json(
        { error: classified.error },
        { status: classified.status, headers: NO_STORE_HEADERS },
      );
    }

    const asset = getPlannerAsset(row.asset_key);
    if (!asset) {
      return NextResponse.json(
        { error: 'download_unavailable' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        asset: { filename: asset.filename, title: asset.title },
        remainingDownloads: row.max_downloads - row.download_count,
        expiresAt: row.expires_at,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: 'download_unavailable' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = consumeSchema.safeParse(rawBody);
  if (!parsed.success || !isValidRawToken(parsed.data.token)) {
    return NextResponse.json(
      { error: 'invalid_token' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  // Validate R2 config BEFORE consuming a download attempt so misconfiguration never burns tokens.
  try {
    assertR2Configured();
  } catch {
    return NextResponse.json(
      { error: 'download_unavailable' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const tokenHash = hashToken(parsed.data.token);

  try {
    const admin = createAdminClient();

    // Validate the token's asset_key against the allowlist before atomic consumption.
    const { data: preview, error: previewErr } = await admin
      .from('download_tokens')
      .select('asset_key, download_count, max_downloads, expires_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (previewErr) {
      return NextResponse.json(
        { error: 'download_unavailable' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (!preview) {
      return NextResponse.json(
        { error: 'invalid_token' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (
      new Date(preview.expires_at).getTime() <= Date.now() ||
      preview.download_count >= preview.max_downloads
    ) {
      const classified = classifyUnavailableToken(preview);
      return NextResponse.json(
        { error: classified.error },
        { status: classified.status, headers: NO_STORE_HEADERS },
      );
    }

    if (!getPlannerAsset(preview.asset_key)) {
      return NextResponse.json(
        { error: 'download_unavailable' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    const { data: rows, error } = await admin.rpc('consume_download_token', {
      p_token_hash: tokenHash,
    });

    if (error) {
      return NextResponse.json(
        { error: 'download_unavailable' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    const consumed = Array.isArray(rows) ? rows[0] : undefined;
    if (!consumed) {
      const { data: existing, error: lookupErr } = await admin
        .from('download_tokens')
        .select('download_count, max_downloads, expires_at')
        .eq('token_hash', tokenHash)
        .maybeSingle();

      if (lookupErr) {
        return NextResponse.json(
          { error: 'download_unavailable' },
          { status: 503, headers: NO_STORE_HEADERS },
        );
      }

      if (!existing) {
        return NextResponse.json(
          { error: 'invalid_token' },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }

      const classified = classifyUnavailableToken(existing);
      return NextResponse.json(
        { error: classified.error },
        { status: classified.status, headers: NO_STORE_HEADERS },
      );
    }

    const asset = getPlannerAsset(consumed.asset_key);
    if (!asset) {
      return NextResponse.json(
        { error: 'download_unavailable' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    const url = await createPresignedDownloadUrl(
      asset.key,
      asset.filename,
      PRESIGNED_URL_TTL_SECONDS,
    );

    return NextResponse.json(
      {
        ok: true,
        url,
        filename: asset.filename,
        expiresInSeconds: PRESIGNED_URL_TTL_SECONDS,
        remainingDownloads: consumed.max_downloads - consumed.download_count,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: 'download_unavailable' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
