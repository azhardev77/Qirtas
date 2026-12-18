import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLANNER_ASSET } from '@/lib/planner-files';

const mockCreateAdminClient = vi.fn();
const mockAssertStorageConfigured = vi.fn();
const mockCreatePresignedDownloadUrl = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}));

vi.mock('@/lib/r2', () => ({
  assertStorageConfigured: mockAssertStorageConfigured,
  createPresignedDownloadUrl: mockCreatePresignedDownloadUrl,
}));

function validPreviewRow(
  overrides?: Partial<{
    asset_key: string;
    download_count: number;
    max_downloads: number;
    expires_at: string;
  }>,
) {
  return {
    asset_key: DEFAULT_PLANNER_ASSET.key,
    download_count: 1,
    max_downloads: 5,
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
    ...overrides,
  };
}

describe('/api/download', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');
    vi.clearAllMocks();
    mockAssertStorageConfigured.mockImplementation(() => {});
    mockCreatePresignedDownloadUrl.mockResolvedValue(
      'https://r2.example.test/signed.pdf?sig=123',
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('HEAD and GET never call consume_download_token and set security headers', async () => {
    const { generateToken } = await import('@/lib/tokens');
    const rawToken = generateToken();
    const rpc = vi.fn();

    mockCreateAdminClient.mockReturnValue({
      rpc,
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: validPreviewRow(),
              error: null,
            }),
          }),
        }),
      }),
    });

    const { GET, HEAD } = await import('@/app/api/download/route');
    const headRes = await HEAD();
    expect(headRes.status).toBe(204);
    expect(headRes.headers.get('cache-control')).toBe('no-store');
    expect(headRes.headers.get('referrer-policy')).toBe('no-referrer');

    const getRes = await GET(
      new Request(`http://localhost:3000/api/download?token=${rawToken}`),
    );
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('cache-control')).toBe('no-store');
    expect(getRes.headers.get('referrer-policy')).toBe('no-referrer');
    const body = await getRes.json();
    expect(body.remainingDownloads).toBe(4);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('POST checks storage config and asset allowlist BEFORE consuming token', async () => {
    const { generateToken } = await import('@/lib/tokens');
    const rawToken = generateToken();
    const rpc = vi.fn();

    mockAssertStorageConfigured.mockImplementationOnce(() => {
      throw new Error('Missing required environment variable: R2_BUCKET_NAME');
    });
    mockCreateAdminClient.mockReturnValue({
      rpc,
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: validPreviewRow(),
              error: null,
            }),
          }),
        }),
      }),
    });

    const { POST } = await import('@/app/api/download/route');
    const r2ErrRes = await POST(
      new Request('http://localhost:3000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken }),
      }),
    );
    expect(r2ErrRes.status).toBe(503);
    expect(await r2ErrRes.json()).toEqual({ error: 'download_unavailable' });
    expect(rpc).not.toHaveBeenCalled();

    // Disallowed asset key must also not consume a download attempt
    mockCreateAdminClient.mockReturnValue({
      rpc,
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: validPreviewRow({ asset_key: 'unlisted/secret.pdf' }),
              error: null,
            }),
          }),
        }),
      }),
    });
    const badAssetRes = await POST(
      new Request('http://localhost:3000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken }),
      }),
    );
    expect(badAssetRes.status).toBe(503);
    expect(await badAssetRes.json()).toEqual({ error: 'download_unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('POST consumes atomically via RPC and returns presigned URL', async () => {
    const { generateToken, hashToken } = await import('@/lib/tokens');
    const rawToken = generateToken();
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'tok-1',
          lead_id: 'lead-1',
          asset_key: DEFAULT_PLANNER_ASSET.key,
          download_count: 2,
          max_downloads: 5,
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          last_downloaded_at: new Date().toISOString(),
        },
      ],
      error: null,
    });
    mockCreateAdminClient.mockReturnValue({
      rpc,
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: validPreviewRow(),
              error: null,
            }),
          }),
        }),
      }),
    });

    const { POST } = await import('@/app/api/download/route');
    const res = await POST(
      new Request('http://localhost:3000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken }),
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(rpc).toHaveBeenCalledWith('consume_download_token', {
      p_token_hash: hashToken(rawToken),
    });
    const body = await res.json();
    expect(body).toMatchObject({
      ok: true,
      url: 'https://r2.example.test/signed.pdf?sig=123',
      expiresInSeconds: 120,
      remainingDownloads: 3,
    });
  });

  it('maps expired, exhausted, and invalid tokens to 410 / 400 without leaking DB errors', async () => {
    const { generateToken } = await import('@/lib/tokens');
    const rawToken = generateToken();
    const { POST } = await import('@/app/api/download/route');

    // Expired
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn(),
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: validPreviewRow({
                expires_at: new Date(Date.now() - 60_000).toISOString(),
              }),
              error: null,
            }),
          }),
        }),
      }),
    });
    const expRes = await POST(
      new Request('http://localhost:3000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken }),
      }),
    );
    expect(expRes.status).toBe(410);
    expect(await expRes.json()).toEqual({ error: 'token_expired' });

    // Exhausted
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn(),
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: validPreviewRow({ download_count: 5, max_downloads: 5 }),
              error: null,
            }),
          }),
        }),
      }),
    });
    const exhRes = await POST(
      new Request('http://localhost:3000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken }),
      }),
    );
    expect(exhRes.status).toBe(410);
    expect(await exhRes.json()).toEqual({ error: 'token_exhausted' });

    // Malformed
    const badRes = await POST(
      new Request('http://localhost:3000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'bad' }),
      }),
    );
    expect(badRes.status).toBe(400);
    expect(await badRes.json()).toEqual({ error: 'invalid_token' });
  });
});
