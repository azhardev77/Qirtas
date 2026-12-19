import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('lib/origin assertSameOrigin', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qirtas.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('allows matching Origin or Sec-Fetch-Site: same-origin', async () => {
    const { assertSameOrigin } = await import('@/lib/origin');

    expect(
      assertSameOrigin(
        new Request('https://qirtas.example/api/admin/posts', {
          method: 'POST',
          headers: { origin: 'https://qirtas.example' },
        }),
      ),
    ).toEqual({ ok: true });

    expect(
      assertSameOrigin(
        new Request('http://localhost:3000/api/admin/posts', {
          method: 'POST',
          headers: { origin: 'http://localhost:3000' },
        }),
      ),
    ).toEqual({ ok: true });

    expect(
      assertSameOrigin(
        new Request('https://qirtas.example/api/admin/posts', {
          method: 'DELETE',
          headers: { 'sec-fetch-site': 'same-origin' },
        }),
      ),
    ).toEqual({ ok: true });
  });

  it('rejects cross-origin, malformed, or missing origin headers with 403', async () => {
    const { assertSameOrigin } = await import('@/lib/origin');

    expect(
      assertSameOrigin(
        new Request('https://qirtas.example/api/admin/posts', {
          method: 'POST',
          headers: { origin: 'https://evil.example' },
        }),
      ),
    ).toEqual({ ok: false, status: 403, error: 'forbidden_origin' });

    expect(
      assertSameOrigin(
        new Request('https://qirtas.example/api/admin/posts', {
          method: 'POST',
          headers: { origin: 'not-a-valid-url' },
        }),
      ),
    ).toEqual({ ok: false, status: 403, error: 'forbidden_origin' });

    expect(
      assertSameOrigin(
        new Request('https://qirtas.example/api/admin/posts', {
          method: 'PATCH',
          headers: { 'sec-fetch-site': 'cross-site' },
        }),
      ),
    ).toEqual({ ok: false, status: 403, error: 'forbidden_origin' });

    expect(
      assertSameOrigin(
        new Request('https://qirtas.example/api/admin/posts', {
          method: 'POST',
        }),
      ),
    ).toEqual({ ok: false, status: 403, error: 'forbidden_origin' });
  });
});
