import 'server-only';
import { publicEnv } from '@/lib/env.public';

export type OriginCheckResult =
  { ok: true } | { ok: false; status: 403; error: 'forbidden_origin' };

function safeOrigin(urlString: string): string | null {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * CSRF defense-in-depth for cookie-authenticated mutating admin endpoints.
 * Requires either a matching `Origin` header or `Sec-Fetch-Site: same-origin`.
 */
export function assertSameOrigin(request: Request): OriginCheckResult {
  const allowed = new Set<string>();
  const configured = safeOrigin(publicEnv.NEXT_PUBLIC_SITE_URL);
  const reqOrigin = safeOrigin(request.url);
  if (configured) allowed.add(configured);
  if (reqOrigin) allowed.add(reqOrigin);

  const originHeader = request.headers.get('origin');
  if (originHeader !== null) {
    const parsedOrigin = safeOrigin(originHeader);
    if (!parsedOrigin || !allowed.has(parsedOrigin)) {
      return { ok: false, status: 403, error: 'forbidden_origin' };
    }
    return { ok: true };
  }

  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'same-origin') {
    return { ok: true };
  }

  return { ok: false, status: 403, error: 'forbidden_origin' };
}
