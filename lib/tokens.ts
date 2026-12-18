import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { publicEnv } from '@/lib/env.public';

const RAW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function isValidRawToken(rawToken: string): boolean {
  return RAW_TOKEN_PATTERN.test(rawToken);
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function buildDownloadPageUrl(rawToken: string): string {
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  return `${base}/d/${encodeURIComponent(rawToken)}`;
}
