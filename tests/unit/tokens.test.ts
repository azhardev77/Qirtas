import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const REQUIRED_ENV = {
  NEXT_PUBLIC_SITE_URL: 'https://qirtas.test/',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
};

describe('lib/tokens and production fail-closed guards', () => {
  beforeEach(() => {
    for (const [k, v] of Object.entries(REQUIRED_ENV)) {
      vi.stubEnv(k, v);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('generates valid random base64url tokens and lowercase SHA-256 hex hashes', async () => {
    const {
      buildDownloadPageUrl,
      generateToken,
      hashToken,
      isValidRawToken,
      safeEqual,
    } = await import('@/lib/tokens');

    const t1 = generateToken();
    const t2 = generateToken();
    expect(t1).not.toBe(t2);
    expect(isValidRawToken(t1)).toBe(true);
    expect(isValidRawToken('short')).toBe(false);
    expect(isValidRawToken(`${t1}!`)).toBe(false);

    const expected = createHash('sha256').update(t1, 'utf8').digest('hex');
    expect(hashToken(t1)).toBe(expected);
    expect(hashToken(t1)).toMatch(/^[0-9a-f]{64}$/);

    expect(safeEqual('secret-value', 'secret-value')).toBe(true);
    expect(safeEqual('secret-value', 'secret-other')).toBe(false);
    expect(safeEqual('short', 'much-longer-secret')).toBe(false);

    expect(buildDownloadPageUrl(t1)).toBe(`https://qirtas.test/d/${t1}`);
  });

  it('fails closed in production when drivers are live/unset or local mode lacks triple-lock', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'false');
    vi.stubEnv('RATE_LIMIT_DRIVER', 'upstash');
    vi.stubEnv('TURNSTILE_MODE', 'verify');
    vi.stubEnv('EMAIL_DRIVER', 'resend');

    const { limitSubscribe } = await import('@/lib/rate-limit');
    const { verifyTurnstileToken } = await import('@/lib/turnstile');
    const { sendPlannerLinkEmail } = await import('@/lib/email');

    await expect(limitSubscribe('1.2.3.4', 'a@example.com')).rejects.toThrow(
      /UPSTASH_REDIS_REST_URL/,
    );
    await expect(verifyTurnstileToken('tok')).rejects.toThrow(
      /TURNSTILE_SECRET_KEY/,
    );
    await expect(
      sendPlannerLinkEmail({
        to: 'a@example.com',
        downloadUrl: 'https://qirtas.test/d/abc',
        idempotencyKey: 'k1',
      }),
    ).rejects.toThrow(/RESEND_API_KEY/);

    vi.resetModules();
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'false');
    vi.stubEnv('RATE_LIMIT_DRIVER', 'memory');
    const blockedRl = await import('@/lib/rate-limit');
    await expect(
      blockedRl.limitSubscribe('1.2.3.4', 'a@example.com'),
    ).rejects.toThrow(/Local driver blocked/);
  });
});
