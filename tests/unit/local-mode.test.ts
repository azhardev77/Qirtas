import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const BASE_PROD_ENV = {
  NEXT_PUBLIC_SITE_URL: 'https://qirtas.app',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site-key',
  NEXT_PUBLIC_META_PIXEL_ID: 'pixel-id',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
  ALLOW_LOCAL_DRIVERS: 'false',
  STORAGE_DRIVER: 'r2',
  EMAIL_DRIVER: 'resend',
  RATE_LIMIT_DRIVER: 'upstash',
  TURNSTILE_MODE: 'verify',
  META_TRACKING_MODE: 'live',
  RESEND_API_KEY: 'dummy-resend-key',
  RESEND_FROM_EMAIL: 'hello@qirtas.app',
  RESEND_WEBHOOK_SECRET: 'dummy-webhook-secret',
  R2_ACCOUNT_ID: 'acct',
  R2_ACCESS_KEY_ID: 'akid',
  R2_SECRET_ACCESS_KEY: 'dummy-r2-secret',
  R2_BUCKET_NAME: 'qirtas-bucket',
  TURNSTILE_SECRET_KEY: 'dummy-turnstile-secret',
  UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
  UPSTASH_REDIS_REST_TOKEN: 'dummy-redis-token',
  META_CAPI_ACCESS_TOKEN: 'dummy-meta-token',
  LEAD_SESSION_SECRET: 'dummy-session-secret',
  CRON_SECRET: 'dummy-cron-secret',
};

function runCheckProdEnv(env: Record<string, string | undefined>): number {
  try {
    execFileSync(
      process.execPath,
      [resolve(process.cwd(), 'scripts/check-prod-env.ts')],
      {
        env: { PATH: process.env.PATH, NODE_ENV: 'production', ...env },
        stdio: 'pipe',
      },
    );
    return 0;
  } catch (err) {
    const e = err as { status?: number };
    return e.status ?? 1;
  }
}

describe('lib/local-mode triple-lock guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('allows local drivers ONLY when all 3 locks hold (even in NODE_ENV=production)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'svc');
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'true');
    vi.stubEnv('VERCEL', '');

    const { assertLocalDriverAllowed, isLocalDriverAllowed } =
      await import('@/lib/local-mode');

    expect(isLocalDriverAllowed()).toBe(true);
    expect(assertLocalDriverAllowed('test')).toBe(true);
    expect(
      isLocalDriverAllowed({
        allowLocalDrivers: 'true',
        siteUrl: 'http://localhost:3000',
        vercel: '',
      }),
    ).toBe(true);
    expect(
      isLocalDriverAllowed({
        allowLocalDrivers: 'true',
        siteUrl: 'http://[::1]:3000',
        vercel: '',
      }),
    ).toBe(true);
  });

  it('fails closed when any of the 3 locks fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'svc');

    const { assertLocalDriverAllowed } = await import('@/lib/local-mode');

    expect(() =>
      assertLocalDriverAllowed('storage:local', {
        allowLocalDrivers: 'false',
        siteUrl: 'http://127.0.0.1:3000',
        vercel: '',
      }),
    ).toThrow(/Local driver blocked/);

    expect(() =>
      assertLocalDriverAllowed('storage:local', {
        allowLocalDrivers: 'true',
        siteUrl: 'https://qirtas.app',
        vercel: '',
      }),
    ).toThrow(/Local driver blocked/);

    expect(() =>
      assertLocalDriverAllowed('storage:local', {
        allowLocalDrivers: 'true',
        siteUrl: 'http://localhost.evil.com',
        vercel: '',
      }),
    ).toThrow(/Local driver blocked/);

    expect(() =>
      assertLocalDriverAllowed('storage:local', {
        allowLocalDrivers: 'true',
        siteUrl: 'http://127.0.0.1:3000',
        vercel: '1',
      }),
    ).toThrow(/Local driver blocked/);
  });

  it('check-prod-env.ts rejects ALLOW_LOCAL_DRIVERS=true, non-live drivers, and missing secrets', () => {
    expect(runCheckProdEnv(BASE_PROD_ENV)).toBe(0);
    expect(
      runCheckProdEnv({ ...BASE_PROD_ENV, ALLOW_LOCAL_DRIVERS: 'true' }),
    ).not.toBe(0);
    expect(
      runCheckProdEnv({ ...BASE_PROD_ENV, STORAGE_DRIVER: 'local' }),
    ).not.toBe(0);
    expect(
      runCheckProdEnv({ ...BASE_PROD_ENV, EMAIL_DRIVER: 'local' }),
    ).not.toBe(0);
    expect(
      runCheckProdEnv({ ...BASE_PROD_ENV, RATE_LIMIT_DRIVER: 'memory' }),
    ).not.toBe(0);
    expect(
      runCheckProdEnv({ ...BASE_PROD_ENV, TURNSTILE_MODE: 'bypass' }),
    ).not.toBe(0);
    expect(runCheckProdEnv({ ...BASE_PROD_ENV, RESEND_API_KEY: '' })).not.toBe(
      0,
    );
  });
});
