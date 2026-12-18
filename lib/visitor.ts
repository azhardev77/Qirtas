import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { requireEnv } from '@/lib/env';

const COOKIE_NAME = 'qirtas_vid';
const COOKIE_DOMAIN_PREFIX = 'qirtas-vid-v1';
const HASH_DOMAIN_PREFIX = 'qirtas-visitor-hash-v1';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year

function signVisitorId(rawId: string): string {
  const secret = requireEnv('LEAD_SESSION_SECRET');
  return createHmac('sha256', secret)
    .update(`${COOKIE_DOMAIN_PREFIX}:${rawId}`)
    .digest('base64url');
}

function parseSignedCookie(cookieValue: string | undefined): string | null {
  if (!cookieValue) return null;
  const dot = cookieValue.indexOf('.');
  if (dot <= 0) return null;
  const rawId = cookieValue.slice(0, dot);
  const sig = cookieValue.slice(dot + 1);
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(rawId) || !sig) return null;

  const expected = signVisitorId(rawId);
  const actualBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (
    actualBuf.byteLength !== expectedBuf.byteLength ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }
  return rawId;
}

export function hashVisitorId(rawId: string): string {
  const secret = requireEnv('LEAD_SESSION_SECRET');
  return createHmac('sha256', secret)
    .update(`${HASH_DOMAIN_PREFIX}:${rawId}`)
    .digest('hex');
}

export async function readVisitorHashIfPresent(): Promise<string | null> {
  const store = await cookies();
  const rawId = parseSignedCookie(store.get(COOKIE_NAME)?.value);
  return rawId ? hashVisitorId(rawId) : null;
}

export async function getOrCreateVisitorIdentity(): Promise<{
  visitorHash: string;
  cookieToSet: string | null;
}> {
  const store = await cookies();
  const existingRawId = parseSignedCookie(store.get(COOKIE_NAME)?.value);
  if (existingRawId) {
    return {
      visitorHash: hashVisitorId(existingRawId),
      cookieToSet: null,
    };
  }

  const newRawId = randomBytes(24).toString('base64url');
  const signed = `${newRawId}.${signVisitorId(newRawId)}`;
  return {
    visitorHash: hashVisitorId(newRawId),
    cookieToSet: signed,
  };
}

export function applyVisitorCookie(
  response: NextResponse,
  signedValue: string | null,
  requestUrl: string,
): void {
  if (!signedValue) return;
  let isHttps = false;
  try {
    isHttps = new URL(requestUrl).protocol === 'https:';
  } catch {
    isHttps = process.env.NODE_ENV === 'production';
  }
  response.cookies.set({
    name: COOKIE_NAME,
    value: signedValue,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE_SECONDS,
    secure: isHttps && process.env.NODE_ENV === 'production',
  });
}
