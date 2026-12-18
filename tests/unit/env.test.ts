import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const REQUIRED_LOCAL_ENV = {
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'local-service-role-key',
} as const;

describe('lib/env', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('parses public and server env with only Phase 0 required variables', async () => {
    for (const [key, value] of Object.entries(REQUIRED_LOCAL_ENV)) {
      vi.stubEnv(key, value);
    }

    const { publicEnv, serverEnv, requireEnv } = await import('@/lib/env');

    expect(publicEnv.NEXT_PUBLIC_SITE_URL).toBe(
      REQUIRED_LOCAL_ENV.NEXT_PUBLIC_SITE_URL,
    );
    expect(publicEnv.NEXT_PUBLIC_SUPABASE_URL).toBe(
      REQUIRED_LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL,
    );
    expect(publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(
      REQUIRED_LOCAL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
    expect(serverEnv.SUPABASE_SERVICE_ROLE_KEY).toBe(
      REQUIRED_LOCAL_ENV.SUPABASE_SERVICE_ROLE_KEY,
    );
    expect(serverEnv.RESEND_API_KEY).toBeUndefined();
    expect(() => requireEnv('RESEND_API_KEY')).toThrow(
      'Missing required environment variable: RESEND_API_KEY',
    );
  });

  it('fails validation when a required variable is missing', async () => {
    for (const [key, value] of Object.entries(REQUIRED_LOCAL_ENV)) {
      vi.stubEnv(key, value);
    }

    const { parseServerEnv } = await import('@/lib/env');

    expect(() => parseServerEnv({})).toThrow(
      /Invalid server environment variables/,
    );
  });
});
