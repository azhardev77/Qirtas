import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockSendPlannerLinkEmail = vi.fn();
const mockVerifyTurnstile = vi.fn();
const mockCreateAdminClient = vi.fn();

vi.mock('@/lib/email', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/email')>();
  return {
    ...actual,
    sendPlannerLinkEmail: mockSendPlannerLinkEmail,
  };
});

vi.mock('@/lib/turnstile', () => ({
  verifyTurnstileToken: mockVerifyTurnstile,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}));

function stubRequiredEnv() {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3000');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');
  vi.stubEnv('ALLOW_LOCAL_DRIVERS', 'true');
  vi.stubEnv('RATE_LIMIT_DRIVER', 'memory');
  vi.stubEnv('VERCEL', '');
}

function makeFakeAdmin(options: {
  existingLead?: { id: string; email: string; status: string } | null;
}) {
  const insertedLeads: Array<Record<string, unknown>> = [];
  const updatedLeads: Array<Record<string, unknown>> = [];
  const insertedTokens: Array<Record<string, unknown>> = [];
  const insertedDeliveries: Array<Record<string, unknown>> = [];
  const updatedDeliveries: Array<Record<string, unknown>> = [];

  const client = {
    from(table: string) {
      if (table === 'leads') {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: options.existingLead ?? null,
                    error: null,
                  }),
                  single: async () => ({
                    data: options.existingLead ?? null,
                    error: null,
                  }),
                };
              },
            };
          },
          insert(payload: Record<string, unknown>) {
            insertedLeads.push(payload);
            return {
              select() {
                return {
                  single: async () => ({
                    data: {
                      id: 'lead-1',
                      email: payload.email,
                      status: payload.status,
                    },
                    error: null,
                  }),
                };
              },
            };
          },
          update(payload: Record<string, unknown>) {
            updatedLeads.push(payload);
            return {
              eq: async () => ({ error: null }),
            };
          },
        };
      }
      if (table === 'download_tokens') {
        return {
          insert(payload: Record<string, unknown>) {
            insertedTokens.push(payload);
            return {
              select() {
                return {
                  single: async () => ({ data: { id: 'tok-1' }, error: null }),
                };
              },
            };
          },
        };
      }
      if (table === 'email_deliveries') {
        return {
          insert(payload: Record<string, unknown>) {
            insertedDeliveries.push(payload);
            return {
              select() {
                return {
                  single: async () => ({ data: { id: 'del-1' }, error: null }),
                };
              },
            };
          },
          update(payload: Record<string, unknown>) {
            updatedDeliveries.push(payload);
            return {
              eq: async () => ({ error: null }),
            };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return {
    client,
    insertedLeads,
    updatedLeads,
    insertedTokens,
    insertedDeliveries,
    updatedDeliveries,
  };
}

describe('POST /api/subscribe', () => {
  beforeEach(async () => {
    stubRequiredEnv();
    vi.clearAllMocks();
    mockVerifyTurnstile.mockResolvedValue(true);
    mockSendPlannerLinkEmail.mockResolvedValue({
      providerMessageId: 're_msg_1',
      mode: 'resend',
    });
    const rl = await import('@/lib/rate-limit');
    rl.resetInMemoryRateLimitForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('normalizes email, stores hashed token only, and records sent delivery', async () => {
    const fake = makeFakeAdmin({ existingLead: null });
    mockCreateAdminClient.mockReturnValue(fake.client);

    const { POST } = await import('@/app/api/subscribe/route');
    const req = new Request('http://localhost:3000/api/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.1',
      },
      body: JSON.stringify({
        email: '  Test.User@Example.COM  ',
        marketingConsent: true,
        consentVersion: '2026-12',
        source: 'landing',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(fake.insertedLeads[0]).toMatchObject({
      email: 'test.user@example.com',
      status: 'active',
      marketing_consent: true,
      consent_version: '2026-12',
      source: 'landing',
    });
    expect(fake.insertedTokens).toHaveLength(1);
    expect(fake.insertedTokens[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(fake.insertedTokens[0].max_downloads).toBe(5);
    expect(fake.updatedDeliveries[0]).toMatchObject({
      status: 'sent',
      provider_message_id: 're_msg_1',
    });
    expect(mockSendPlannerLinkEmail).toHaveBeenCalledTimes(1);
  });

  it('does not re-activate bounced or complained leads and returns generic 200', async () => {
    for (const status of ['bounced', 'complained'] as const) {
      const fake = makeFakeAdmin({
        existingLead: { id: 'lead-s', email: 'sup@example.com', status },
      });
      mockCreateAdminClient.mockReturnValue(fake.client);

      const { POST } = await import('@/app/api/subscribe/route');
      const res = await POST(
        new Request('http://localhost:3000/api/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '203.0.113.2',
          },
          body: JSON.stringify({
            email: 'sup@example.com',
            marketingConsent: true,
          }),
        }),
      );

      expect(res.status).toBe(200);
      expect(fake.updatedLeads).toHaveLength(0);
      expect(fake.insertedTokens).toHaveLength(0);
      expect(mockSendPlannerLinkEmail).not.toHaveBeenCalled();
    }
  });

  it('records failed status and exponential backoff when email send fails', async () => {
    const fake = makeFakeAdmin({ existingLead: null });
    mockCreateAdminClient.mockReturnValue(fake.client);
    mockSendPlannerLinkEmail.mockRejectedValue(new Error('Resend 503'));

    const { POST } = await import('@/app/api/subscribe/route');
    const res = await POST(
      new Request('http://localhost:3000/api/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.3',
        },
        body: JSON.stringify({
          email: 'retryme@example.com',
          marketingConsent: false,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(fake.updatedDeliveries[0]).toMatchObject({
      status: 'failed',
      last_error: 'Resend 503',
    });
    expect(typeof fake.updatedDeliveries[0].next_retry_at).toBe('string');
  });

  it('rejects invalid input (400) and failed Turnstile (403)', async () => {
    const { POST } = await import('@/app/api/subscribe/route');

    const bad = await POST(
      new Request('http://localhost:3000/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bad-email', marketingConsent: true }),
      }),
    );
    expect(bad.status).toBe(400);

    mockVerifyTurnstile.mockResolvedValueOnce(false);
    const bot = await POST(
      new Request('http://localhost:3000/api/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.4',
        },
        body: JSON.stringify({
          email: 'bot@example.com',
          marketingConsent: true,
        }),
      }),
    );
    expect(bot.status).toBe(403);
  });
});
