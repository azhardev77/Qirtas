import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/env';
import { assertLocalDriverAllowed } from '@/lib/local-mode';
import { readLocalAssetFile, verifyLocalDownloadSignature } from '@/lib/r2';

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request: Request) {
  if (serverEnv.STORAGE_DRIVER !== 'local') {
    return NextResponse.json(
      { error: 'not_found' },
      { status: 404, headers: SECURITY_HEADERS },
    );
  }

  try {
    assertLocalDriverAllowed('storage:local');
  } catch {
    return NextResponse.json(
      { error: 'forbidden' },
      { status: 403, headers: SECURITY_HEADERS },
    );
  }

  const params = new URL(request.url).searchParams;
  const key = params.get('key') ?? '';
  const exp = params.get('exp') ?? '';
  const sig = params.get('sig') ?? '';

  const verified = verifyLocalDownloadSignature(key, exp, sig);
  if (!verified.ok) {
    return NextResponse.json(
      {
        error:
          verified.status === 400 ? 'invalid_request' : 'invalid_signature',
      },
      { status: verified.status, headers: SECURITY_HEADERS },
    );
  }

  const bytes = readLocalAssetFile(verified.filePath);
  if (!bytes) {
    return NextResponse.json(
      { error: 'file_not_found' },
      { status: 404, headers: SECURITY_HEADERS },
    );
  }

  const safeFilename = verified.asset.filename.replace(/["\r\n/\\]/g, '_');

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeFilename}"`,
      'Content-Length': String(bytes.byteLength),
    },
  });
}
