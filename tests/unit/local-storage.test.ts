import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLANNER_ASSET } from '@/lib/planner-files';

let tempStorageDir = '';

describe('local storage driver & /api/download/file', () => {
  beforeEach(() => {
    tempStorageDir = mkdtempSync(join(tmpdir(), 'qirtas-local-storage-'));
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'true');
    vi.stubEnv('STORAGE_DRIVER', 'local');
    vi.stubEnv('LOCAL_STORAGE_DIR', tempStorageDir);
    vi.stubEnv('LEAD_SESSION_SECRET', 'test-local-signing-secret-1234567890');
    vi.stubEnv('VERCEL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    if (tempStorageDir) {
      rmSync(tempStorageDir, { recursive: true, force: true });
    }
  });

  function seedTempPdf() {
    const filePath = join(tempStorageDir, DEFAULT_PLANNER_ASSET.key);
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, Buffer.from('%PDF-1.4\n%test\n%%EOF\n', 'utf8'));
  }

  it('assertStorageConfigured validates local file existence and r2 credentials separately', async () => {
    const { assertStorageConfigured } = await import('@/lib/r2');

    // Missing local file throws
    expect(() => assertStorageConfigured(DEFAULT_PLANNER_ASSET.key)).toThrow(
      /Local planner file missing/,
    );

    // Present local file succeeds without any R2 vars
    seedTempPdf();
    expect(() =>
      assertStorageConfigured(DEFAULT_PLANNER_ASSET.key),
    ).not.toThrow();

    // Switching to r2 requires R2 credentials
    vi.resetModules();
    vi.stubEnv('STORAGE_DRIVER', 'r2');
    const r2Mod = await import('@/lib/r2');
    expect(() =>
      r2Mod.assertStorageConfigured(DEFAULT_PLANNER_ASSET.key),
    ).toThrow(/R2_ACCOUNT_ID/);
  });

  it('/api/download/file serves valid signed PDF and rejects traversal, bad sig, and expiry', async () => {
    seedTempPdf();
    const { createPresignedDownloadUrl } = await import('@/lib/r2');
    const { GET } = await import('@/app/api/download/file/route');

    const signedUrl = await createPresignedDownloadUrl(
      DEFAULT_PLANNER_ASSET.key,
      DEFAULT_PLANNER_ASSET.filename,
      120,
    );
    const okRes = await GET(new Request(signedUrl));
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('content-disposition')).toBe(
      `attachment; filename="${DEFAULT_PLANNER_ASSET.filename}"`,
    );
    expect(okRes.headers.get('cache-control')).toBe('no-store');
    expect(okRes.headers.get('referrer-policy')).toBe('no-referrer');
    expect(okRes.headers.get('x-content-type-options')).toBe('nosniff');
    const bytes = new Uint8Array(await okRes.arrayBuffer());
    expect(Buffer.from(bytes).toString('utf8').startsWith('%PDF-')).toBe(true);

    // Tampered signature rejected (403)
    const tampered = new URL(signedUrl);
    tampered.searchParams.set('sig', 'tampered-signature');
    expect((await GET(new Request(tampered.toString()))).status).toBe(403);

    // Expired URL rejected (403)
    const expired = new URL(signedUrl);
    expired.searchParams.set('exp', String(Math.floor(Date.now() / 1000) - 10));
    expect((await GET(new Request(expired.toString()))).status).toBe(403);

    // Path traversal rejected (400)
    const traversal = new URL(signedUrl);
    traversal.searchParams.set('key', '../.env.local');
    expect((await GET(new Request(traversal.toString()))).status).toBe(400);
  });
});
