import 'server-only';
import { publicEnv } from '@/lib/env.public';

const ALLOWED_LOCAL_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
  '::1',
]);

export type LocalModeOptions = {
  allowLocalDrivers?: string;
  siteUrl?: string;
  vercel?: string;
};

export function isLocalDriverAllowed(options?: LocalModeOptions): boolean {
  const allow = options?.allowLocalDrivers ?? process.env.ALLOW_LOCAL_DRIVERS;
  const siteUrl = options?.siteUrl ?? publicEnv.NEXT_PUBLIC_SITE_URL;
  const vercel = options?.vercel ?? process.env.VERCEL;

  if (allow !== 'true') {
    return false;
  }
  if (vercel) {
    return false;
  }
  if (!siteUrl) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(siteUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  return ALLOWED_LOCAL_HOSTNAMES.has(parsed.hostname);
}

export function assertLocalDriverAllowed(
  feature: string,
  options?: LocalModeOptions,
): true {
  if (!isLocalDriverAllowed(options)) {
    throw new Error(
      `Local driver blocked for "${feature}". Requires ALLOW_LOCAL_DRIVERS=true, a localhost/127.0.0.1/[::1] NEXT_PUBLIC_SITE_URL, and VERCEL unset.`,
    );
  }
  return true;
}
