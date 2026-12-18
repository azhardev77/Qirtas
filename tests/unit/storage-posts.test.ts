import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'qirtas-posts-test-'));
  tempDirs.push(dir);
  return dir;
}

describe('lib/storage (posts local driver)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects path traversal and invalid storage keys', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'true');
    vi.stubEnv('STORAGE_DRIVER', 'local');
    vi.stubEnv('LOCAL_STORAGE_DIR', makeTempDir());
    vi.stubEnv('LEAD_SESSION_SECRET', 'test-session-secret-0123456789abcdef');

    const { isValidPostStorageKey, resolveSafeLocalPostPath } =
      await import('@/lib/storage');

    expect(isValidPostStorageKey('posts/2026/12/19/abc-123.pdf')).toBe(true);
    expect(isValidPostStorageKey('posts/2026/12/19/../secret.pdf')).toBe(false);
    expect(isValidPostStorageKey('planners/other.pdf')).toBe(false);
    expect(isValidPostStorageKey('posts/2026/12/19/script.exe')).toBe(false);
    expect(resolveSafeLocalPostPath('../.env.local')).toBeNull();
    expect(
      resolveSafeLocalPostPath('posts/2026/12/19/..\\evil.pdf'),
    ).toBeNull();
  });

  it('saves, signs, verifies, reads byte ranges, and deletes local post files', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'true');
    vi.stubEnv('STORAGE_DRIVER', 'local');
    vi.stubEnv('LOCAL_STORAGE_DIR', makeTempDir());
    vi.stubEnv('LEAD_SESSION_SECRET', 'test-session-secret-0123456789abcdef');

    const storage = await import('@/lib/storage');
    const bytes = new TextEncoder().encode('%PDF-1.4\nhello qirtas world');

    const saved = await storage.savePostFile({
      postDate: '2026-12-19',
      fileBytes: bytes,
      ext: 'pdf',
      contentType: 'application/pdf',
    });

    expect(saved.storageDriver).toBe('local');
    expect(saved.storageKey).toMatch(/^posts\/2026\/12\/19\/[a-f0-9-]+\.pdf$/);

    const signedUrl = await storage.createPostSignedUrl(
      saved.storageKey,
      'planner.pdf',
      { inline: true, ttlSeconds: 120 },
    );
    const parsed = new URL(signedUrl, 'http://127.0.0.1:3000');
    const key = parsed.searchParams.get('key')!;
    const disp = parsed.searchParams.get('disp')!;
    const exp = parsed.searchParams.get('exp')!;
    const fn = parsed.searchParams.get('fn')!;
    const sig = parsed.searchParams.get('sig')!;

    const verified = storage.verifyPostFileSignature(key, disp, exp, fn, sig);
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(storage.statLocalPostFile(verified.filePath)).toBe(
        bytes.byteLength,
      );
      const range = storage.readLocalPostByteRange(verified.filePath, 0, 4);
      expect(range?.toString('ascii')).toBe('%PDF-');
    }

    // Tampered signature rejected
    expect(
      storage.verifyPostFileSignature(key, disp, exp, fn, 'bad-sig'),
    ).toEqual({ ok: false, status: 403 });

    // Expired timestamp rejected
    expect(
      storage.verifyPostFileSignature(key, disp, '1000000000', fn, sig),
    ).toEqual({ ok: false, status: 403 });

    await storage.deletePostFile(saved.storageKey);
    if (verified.ok) {
      expect(storage.statLocalPostFile(verified.filePath)).toBeNull();
    }
  });
});
