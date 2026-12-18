import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/env';
import { assertLocalDriverAllowed } from '@/lib/local-mode';
import {
  readLocalPostByteRange,
  statLocalPostFile,
  verifyPostFileSignature,
} from '@/lib/storage';

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function parseRangeHeader(
  header: string,
  totalSize: number,
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;

  let start: number;
  let end: number;
  if (!startStr && endStr) {
    const suffix = Number(endStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    end = endStr ? Number(endStr) : totalSize - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
    end = Math.min(end, totalSize - 1);
  }

  if (start < 0 || start >= totalSize || end < start) return null;
  return { start, end };
}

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
  const disp = params.get('disp') ?? '';
  const exp = params.get('exp') ?? '';
  const fn = params.get('fn') ?? '';
  const sig = params.get('sig') ?? '';

  const verified = verifyPostFileSignature(key, disp, exp, fn, sig);
  if (!verified.ok) {
    return NextResponse.json(
      {
        error:
          verified.status === 400 ? 'invalid_request' : 'invalid_signature',
      },
      { status: verified.status, headers: SECURITY_HEADERS },
    );
  }

  const totalSize = statLocalPostFile(verified.filePath);
  if (totalSize === null || totalSize === 0) {
    return NextResponse.json(
      { error: 'file_not_found' },
      { status: 404, headers: SECURITY_HEADERS },
    );
  }

  const rangeHeader = request.headers.get('range');
  if (rangeHeader) {
    const range = parseRangeHeader(rangeHeader, totalSize);
    if (!range) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          ...SECURITY_HEADERS,
          'Content-Range': `bytes */${totalSize}`,
        },
      });
    }
    const chunk = readLocalPostByteRange(
      verified.filePath,
      range.start,
      range.end,
    );
    if (!chunk) {
      return NextResponse.json(
        { error: 'read_failed' },
        { status: 500, headers: SECURITY_HEADERS },
      );
    }

    return new NextResponse(new Uint8Array(chunk), {
      status: 206,
      headers: {
        ...SECURITY_HEADERS,
        'Content-Type': verified.contentType,
        'Content-Disposition': `${verified.disp}; filename="${verified.filename}"`,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${range.start}-${range.end}/${totalSize}`,
        'Content-Length': String(chunk.byteLength),
      },
    });
  }

  const bytes = readLocalPostByteRange(verified.filePath, 0, totalSize - 1);
  if (!bytes) {
    return NextResponse.json(
      { error: 'read_failed' },
      { status: 500, headers: SECURITY_HEADERS },
    );
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': verified.contentType,
      'Content-Disposition': `${verified.disp}; filename="${verified.filename}"`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(bytes.byteLength),
    },
  });
}
