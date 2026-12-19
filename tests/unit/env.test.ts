import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const REQUIRED_LOCAL_ENV = {
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'local-service-role-key',
} as const;

describe('lib/env and lib/env.public', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('parses public env without importing server-only', async () => {
    for (const [key, value] of Object.entries(REQUIRED_LOCAL_ENV)) {
      vi.stubEnv(key, value);
    }

    const publicSource = readFileSync(
      resolve(process.cwd(), 'lib/env.public.ts'),
      'utf8',
    );
    expect(publicSource).not.toContain('server-only');
    expect(publicSource).not.toContain("from 'zod'");

    const { publicEnv, parsePublicEnv } = await import('@/lib/env.public');

    expect(publicEnv.NEXT_PUBLIC_SITE_URL).toBe(
      REQUIRED_LOCAL_ENV.NEXT_PUBLIC_SITE_URL,
    );
    expect(publicEnv.NEXT_PUBLIC_SUPABASE_URL).toBe(
      REQUIRED_LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL,
    );
    expect(publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(
      REQUIRED_LOCAL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
    expect(publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBeUndefined();
    expect(() => parsePublicEnv({})).toThrow(
      /Invalid public environment variables/,
    );
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_SITE_URL: 'ftp://invalid.example',
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'abc',
      }),
    ).toThrow(/Invalid public environment variables/);
  });

  it('parses server env with server-only guard and validates requireEnv', async () => {
    for (const [key, value] of Object.entries(REQUIRED_LOCAL_ENV)) {
      vi.stubEnv(key, value);
    }

    const serverSource = readFileSync(
      resolve(process.cwd(), 'lib/env.ts'),
      'utf8',
    );
    expect(serverSource.startsWith("import 'server-only';")).toBe(true);

    const { serverEnv, parseServerEnv, requireEnv } = await import('@/lib/env');

    expect(serverEnv.SUPABASE_SERVICE_ROLE_KEY).toBe(
      REQUIRED_LOCAL_ENV.SUPABASE_SERVICE_ROLE_KEY,
    );
    expect(serverEnv.RESEND_API_KEY).toBeUndefined();
    expect(() => requireEnv('RESEND_API_KEY')).toThrow(
      'Missing required environment variable: RESEND_API_KEY',
    );
    expect(() => parseServerEnv({})).toThrow(
      /Invalid server environment variables/,
    );
  });

  it('keeps .env.example in sync with publicEnvSchema and serverEnvSchema', async () => {
    for (const [key, value] of Object.entries(REQUIRED_LOCAL_ENV)) {
      vi.stubEnv(key, value);
    }

    const { PUBLIC_ENV_KEYS } = await import('@/lib/env.public');
    const { serverEnvSchema } = await import('@/lib/env');

    const exampleKeys = readFileSync(
      resolve(process.cwd(), '.env.example'),
      'utf8',
    )
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.split('=')[0]);

    const schemaKeys = [
      ...PUBLIC_ENV_KEYS,
      ...Object.keys(serverEnvSchema.shape),
    ];

    expect(schemaKeys).toEqual(exampleKeys);
  });

  it('keeps scripts/check-prod-env.ts in sync with publicEnvSchema and serverEnvSchema', async () => {
    for (const [key, value] of Object.entries(REQUIRED_LOCAL_ENV)) {
      vi.stubEnv(key, value);
    }

    const { PUBLIC_ENV_KEYS } = await import('@/lib/env.public');
    const { serverEnvSchema } = await import('@/lib/env');

    const checkScriptSource = readFileSync(
      resolve(process.cwd(), 'scripts/check-prod-env.ts'),
      'utf8',
    );
    const arrayMatch = checkScriptSource.match(
      /const REQUIRED_PRODUCTION_ENV_VARS = \[([\s\S]*?)\] as const;/,
    );
    expect(arrayMatch).not.toBeNull();
    const scriptKeys = Array.from(
      arrayMatch![1].matchAll(/'([A-Z0-9_]+)'/g),
      (m) => m[1],
    );

    const schemaKeys = [
      ...PUBLIC_ENV_KEYS,
      ...Object.keys(serverEnvSchema.shape),
    ];

    expect(scriptKeys).toEqual(schemaKeys);
  });

  it('supports check-prod-env.ts --free-launch with STORAGE_DRIVER=supabase and EMAIL_DRIVER=off', () => {
    const scriptPath = resolve(process.cwd(), 'scripts/check-prod-env.ts');
    const baseFreeEnv = {
      ...process.env,
      NEXT_PUBLIC_SITE_URL: 'https://qirtas.vercel.app',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      LEAD_SESSION_SECRET: 'a'.repeat(64),
      CRON_SECRET: 'b'.repeat(64),
      STORAGE_DRIVER: 'supabase',
      EMAIL_DRIVER: 'off',
      ALLOW_LOCAL_DRIVERS: '',
      RATE_LIMIT_DRIVER: '',
      TURNSTILE_MODE: '',
    };

    const okRun = spawnSync(
      process.execPath,
      ['--experimental-strip-types', scriptPath, '--free-launch'],
      { env: baseFreeEnv, encoding: 'utf8' },
    );
    expect(okRun.status).toBe(0);
    expect(okRun.stdout).toContain('Free-launch environment check passed');

    const badLocalRun = spawnSync(
      process.execPath,
      ['--experimental-strip-types', scriptPath, '--free-launch'],
      {
        env: { ...baseFreeEnv, ALLOW_LOCAL_DRIVERS: 'true' },
        encoding: 'utf8',
      },
    );
    expect(badLocalRun.status).toBe(1);

    const badStorageRun = spawnSync(
      process.execPath,
      ['--experimental-strip-types', scriptPath, '--free-launch'],
      {
        env: { ...baseFreeEnv, STORAGE_DRIVER: 'local' },
        encoding: 'utf8',
      },
    );
    expect(badStorageRun.status).toBe(1);

    const missingSecretRun = spawnSync(
      process.execPath,
      ['--experimental-strip-types', scriptPath, '--free-launch'],
      {
        env: { ...baseFreeEnv, LEAD_SESSION_SECRET: '' },
        encoding: 'utf8',
      },
    );
    expect(missingSecretRun.status).toBe(1);
  });
});
