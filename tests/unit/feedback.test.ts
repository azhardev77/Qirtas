import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockInsert = vi.fn();
const mockUpdateMaybeSingle = vi.fn();
const mockDeleteMaybeSingle = vi.fn();
const mockLimitFeedback = vi.fn();
const mockVerifyTurnstile = vi.fn();
const mockRequireAdminAal2 = vi.fn();
const mockGetOrCreateVisitor = vi.fn();
const mockApplyVisitorCookie = vi.fn();

vi.mock('@/lib/rate-limit', () => ({
  extractClientIp: () => '127.0.0.1',
  limitFeedback: (...args: unknown[]) => mockLimitFeedback(...args),
}));

vi.mock('@/lib/turnstile', () => ({
  verifyTurnstileToken: (...args: unknown[]) => mockVerifyTurnstile(...args),
}));

vi.mock('@/lib/visitor', () => ({
  getOrCreateVisitorIdentity: () => mockGetOrCreateVisitor(),
  applyVisitorCookie: (...args: unknown[]) => mockApplyVisitorCookie(...args),
}));

vi.mock('@/lib/admin-auth', () => ({
  requireAdminAal2: () => mockRequireAdminAal2(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table !== 'feedback_messages') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        insert: mockInsert,
        select: () => ({
          order: () => ({
            limit: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
        }),
        update: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: mockUpdateMaybeSingle,
            }),
          }),
        }),
        delete: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: mockDeleteMaybeSingle,
            }),
          }),
        }),
      };
    },
  }),
}));

describe('feedback API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qirtas.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    mockLimitFeedback.mockResolvedValue({ success: true });
    mockVerifyTurnstile.mockResolvedValue(true);
    mockGetOrCreateVisitor.mockResolvedValue({
      visitorHash: 'a'.repeat(64),
      cookieToSet: null,
    });
    mockInsert.mockResolvedValue({ error: null });
    mockUpdateMaybeSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-4111-8111-111111111111',
        status: 'read',
        updated_at: '2026-12-19T12:00:00Z',
      },
      error: null,
    });
    mockDeleteMaybeSingle.mockResolvedValue({
      data: { id: '11111111-1111-4111-8111-111111111111' },
      error: null,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('POST /api/feedback rejects invalid input with 400', async () => {
    const { POST } = await import('@/app/api/feedback/route');
    const res = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '',
          topic: 'feedback',
          message: 'hi',
        }),
      }),
    );
    expect(res.status).toBe(400);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('POST /api/feedback accepts anonymous submission with null email (201)', async () => {
    const { POST } = await import('@/app/api/feedback/route');
    const res = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reader',
          topic: 'dua_request',
          message: 'Please remember me in your prayers.',
        }),
      }),
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as { ok?: boolean; message?: string };
    expect(json.ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Reader',
        email: null,
        topic: 'dua_request',
        status: 'new',
        visitor_hash: 'a'.repeat(64),
      }),
    );
  });

  it('POST /api/feedback normalizes optional email (201)', async () => {
    const { POST } = await import('@/app/api/feedback/route');
    const res = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reader',
          email: '  TEST@Example.COM  ',
          topic: 'content_correction',
          message: 'Small typo noticed on the guide page.',
        }),
      }),
    );
    expect(res.status).toBe(201);
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'test@example.com',
        status: 'new',
      }),
    );
  });

  it('POST /api/feedback enforces Turnstile failure (403) and rate limit (429)', async () => {
    const { POST } = await import('@/app/api/feedback/route');

    mockVerifyTurnstile.mockResolvedValueOnce(false);
    const badTurnstile = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reader',
          topic: 'feedback',
          message: 'Hello world feedback message.',
        }),
      }),
    );
    expect(badTurnstile.status).toBe(403);
    expect(mockInsert).not.toHaveBeenCalled();

    mockLimitFeedback.mockResolvedValueOnce({ success: false });
    const limited = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reader',
          topic: 'feedback',
          message: 'Hello world feedback message.',
        }),
      }),
    );
    expect(limited.status).toBe(429);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('GET /api/admin/feedback blocks unauthenticated (401) and aal1 (403)', async () => {
    const { GET } = await import('@/app/api/admin/feedback/route');

    mockRequireAdminAal2.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: 'unauthorized',
    });
    const unauth = await GET(
      new Request('https://qirtas.example/api/admin/feedback?status=new'),
    );
    expect(unauth.status).toBe(401);

    mockRequireAdminAal2.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'mfa_required',
    });
    const aal1 = await GET(
      new Request('https://qirtas.example/api/admin/feedback?status=new'),
    );
    expect(aal1.status).toBe(403);
  });

  it('PATCH /api/admin/feedback/[id] blocks cross-origin (403) and allows valid update (200)', async () => {
    const { PATCH } = await import('@/app/api/admin/feedback/[id]/route');
    const id = '11111111-1111-4111-8111-111111111111';

    const crossOrigin = await PATCH(
      new Request(`https://qirtas.example/api/admin/feedback/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          origin: 'https://evil.example',
        },
        body: JSON.stringify({ status: 'read' }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(crossOrigin.status).toBe(403);
    expect(mockRequireAdminAal2).not.toHaveBeenCalled();

    mockRequireAdminAal2.mockResolvedValueOnce({
      ok: true,
      userId: 'admin-1',
      email: 'admin@example.test',
    });
    const okRes = await PATCH(
      new Request(`https://qirtas.example/api/admin/feedback/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          origin: 'https://qirtas.example',
        },
        body: JSON.stringify({ status: 'read' }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as {
      ok?: boolean;
      message?: { status: string };
    };
    expect(json.ok).toBe(true);
    expect(json.message?.status).toBe('read');
  });

  it('POST /api/feedback rejects URL/HTML spam (400 plain_text_only) while allowing optional email', async () => {
    const { POST } = await import('@/app/api/feedback/route');

    const urlSpam = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reader',
          email: 'reader@example.com',
          topic: 'feedback',
          message: 'Visit https://spam.example now',
        }),
      }),
    );
    expect(urlSpam.status).toBe(400);
    expect(await urlSpam.json()).toEqual(
      expect.objectContaining({ error: 'plain_text_only' }),
    );
    expect(mockInsert).not.toHaveBeenCalled();

    const htmlSpam = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '<script>alert(1)</script>',
          topic: 'feedback',
          message: 'Legit plain text body',
        }),
      }),
    );
    expect(htmlSpam.status).toBe(400);
    expect(mockInsert).not.toHaveBeenCalled();

    const wwwSpam = await POST(
      new Request('https://qirtas.example/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Reader',
          topic: 'feedback',
          message: 'Check www.spam.example for deals',
        }),
      }),
    );
    expect(wwwSpam.status).toBe(400);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('DELETE /api/admin/feedback/[id] enforces origin/auth and deletes row (200)', async () => {
    const { DELETE } = await import('@/app/api/admin/feedback/[id]/route');
    const id = '11111111-1111-4111-8111-111111111111';

    const badOrigin = await DELETE(
      new Request(`https://qirtas.example/api/admin/feedback/${id}`, {
        method: 'DELETE',
        headers: { origin: 'https://evil.example' },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(badOrigin.status).toBe(403);
    expect(mockRequireAdminAal2).not.toHaveBeenCalled();

    mockRequireAdminAal2.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: 'unauthorized',
    });
    const unauth = await DELETE(
      new Request(`https://qirtas.example/api/admin/feedback/${id}`, {
        method: 'DELETE',
        headers: { origin: 'https://qirtas.example' },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(unauth.status).toBe(401);

    mockRequireAdminAal2.mockResolvedValueOnce({
      ok: true,
      userId: 'admin-1',
      email: 'admin@example.test',
    });
    const okRes = await DELETE(
      new Request(`https://qirtas.example/api/admin/feedback/${id}`, {
        method: 'DELETE',
        headers: { origin: 'https://qirtas.example' },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, deletedId: id });
  });
});
