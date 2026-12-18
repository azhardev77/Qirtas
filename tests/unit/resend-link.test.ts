import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockIssueInitialPlannerDelivery = vi.fn();
const mockVerifyTurnstile = vi.fn();
const mockCreateAdminClient = vi.fn();

vi.mock('@/lib/email/deliver', () => ({
  issueInitialPlannerDelivery: mockIssueInitialPlannerDelivery,
}));

vi.mock('@/lib/turnstile', () => ({
  verifyTurnstileToken: mockVerifyTurnstile,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}));

describe('POST /api/resend-link', () => {
  beforeEach(async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');
    vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'true');
    vi.stubEnv('RATE_LIMIT_DRIVER', 'memory');
    vi.stubEnv('VERCEL', '');
    vi.clearAllMocks();
    mockVerifyTurnstile.mockResolvedValue(true);
    mockIssueInitialPlannerDelivery.mockResolvedValue({
      status: 'sent',
      providerMessageId: 're_resend_1',
    });
    const rl = await import('@/lib/rate-limit');
    rl.resetInMemoryRateLimitForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('returns identical generic 200 for missing, suppressed, and active leads', async () => {
    const { POST } = await import('@/app/api/resend-link/route');
    const bodies: unknown[] = [];

    for (const [idx, lead] of [
      null,
      { id: 'l-bounced', email: 'bounced@example.com', status: 'bounced' },
      { id: 'l-active', email: 'active@example.com', status: 'active' },
    ].entries()) {
      mockCreateAdminClient.mockReturnValue({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: lead, error: null }),
            }),
          }),
        }),
      });

      const res = await POST(
        new Request('http://localhost:3000/api/resend-link', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': `203.0.113.${10 + idx}`,
          },
          body: JSON.stringify({
            email: lead?.email ?? 'missing@example.com',
          }),
        }),
      );
      expect(res.status).toBe(200);
      bodies.push(await res.json());
    }

    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[1]).toEqual(bodies[2]);
    expect(mockIssueInitialPlannerDelivery).toHaveBeenCalledTimes(1);
    expect(mockIssueInitialPlannerDelivery).toHaveBeenCalledWith(
      expect.anything(),
      {
        leadId: 'l-active',
        email: 'active@example.com',
        idempotencyPrefix: 'resend',
      },
    );
  });

  it('enforces stricter per-email rate limit (max 2)', async () => {
    mockCreateAdminClient.mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    });

    const { POST } = await import('@/app/api/resend-link/route');
    const makeReq = () =>
      new Request('http://localhost:3000/api/resend-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.50',
        },
        body: JSON.stringify({ email: 'limited@example.com' }),
      });

    expect((await POST(makeReq())).status).toBe(200);
    expect((await POST(makeReq())).status).toBe(200);
    expect((await POST(makeReq())).status).toBe(429);
  });
});
