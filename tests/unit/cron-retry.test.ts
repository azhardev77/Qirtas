import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateAdminClient = vi.fn();
const mockSendPlannerLinkEmail = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}));

vi.mock('@/lib/email', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/email')>();
  return {
    ...actual,
    sendPlannerLinkEmail: mockSendPlannerLinkEmail,
  };
});

describe('/api/cron/retry-deliveries', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');
    vi.stubEnv('CRON_SECRET', 'cron-secret-value');
    vi.clearAllMocks();
    mockSendPlannerLinkEmail.mockResolvedValue({
      providerMessageId: 're_retry_1',
      mode: 'resend',
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('rejects missing or wrong bearer secret with 401', async () => {
    const { GET, POST } = await import('@/app/api/cron/retry-deliveries/route');

    expect(
      (
        await GET(
          new Request('http://localhost:3000/api/cron/retry-deliveries'),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await POST(
          new Request('http://localhost:3000/api/cron/retry-deliveries', {
            method: 'POST',
            headers: { Authorization: 'Bearer wrong-secret' },
          }),
        )
      ).status,
    ).toBe(401);
  });

  it('rotates token on retry, skips suppressed leads, and handles backoff/cap', async () => {
    const tokenInserts: Array<Record<string, unknown>> = [];
    const tokenRotations: Array<Record<string, unknown>> = [];
    const deliveryUpdates: Array<{
      id: string;
      payload: Record<string, unknown>;
    }> = [];

    const claimedRows = [
      {
        id: 'del-ok',
        lead_id: 'lead-active',
        idempotency_key: 'welcome:lead-active:tok-old',
        provider_message_id: null,
        template: 'planner-link',
        status: 'sending',
        attempts: 2,
        max_attempts: 5,
        next_retry_at: null,
        last_error: 'prev',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'del-suppressed',
        lead_id: 'lead-bounced',
        idempotency_key: 'welcome:lead-bounced:tok-old',
        provider_message_id: null,
        template: 'planner-link',
        status: 'sending',
        attempts: 2,
        max_attempts: 5,
        next_retry_at: null,
        last_error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'del-cap',
        lead_id: 'lead-cap',
        idempotency_key: 'welcome:lead-cap:tok-old',
        provider_message_id: null,
        template: 'planner-link',
        status: 'sending',
        attempts: 5,
        max_attempts: 5,
        next_retry_at: null,
        last_error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const leadsById: Record<
      string,
      { id: string; email: string; status: string }
    > = {
      'lead-active': {
        id: 'lead-active',
        email: 'active@example.com',
        status: 'active',
      },
      'lead-bounced': {
        id: 'lead-bounced',
        email: 'bounced@example.com',
        status: 'bounced',
      },
      'lead-cap': {
        id: 'lead-cap',
        email: 'cap@example.com',
        status: 'active',
      },
    };

    mockSendPlannerLinkEmail.mockImplementation(
      async ({ to }: { to: string }) => {
        if (to === 'cap@example.com') {
          throw new Error('Permanent SMTP failure');
        }
        return { providerMessageId: 're_retry_ok', mode: 'resend' };
      },
    );

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: claimedRows, error: null }),
      from(table: string) {
        if (table === 'leads') {
          return {
            select: () => ({
              eq: (_col: string, id: string) => ({
                maybeSingle: async () => ({
                  data: leadsById[id] ?? null,
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'download_tokens') {
          return {
            insert(payload: Record<string, unknown>) {
              tokenInserts.push(payload);
              return {
                select: () => ({
                  single: async () => ({
                    data: { id: `tok-new-${tokenInserts.length}` },
                    error: null,
                  }),
                }),
              };
            },
            update(payload: Record<string, unknown>) {
              tokenRotations.push(payload);
              return {
                eq: () => ({
                  eq: () => ({
                    neq: () => ({
                      gt: async () => ({ error: null }),
                    }),
                  }),
                }),
              };
            },
          };
        }
        if (table === 'email_deliveries') {
          return {
            update(payload: Record<string, unknown>) {
              return {
                eq: async (_col: string, id: string) => {
                  deliveryUpdates.push({ id, payload });
                  return { error: null };
                },
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    });

    const { POST } = await import('@/app/api/cron/retry-deliveries/route');
    const res = await POST(
      new Request('http://localhost:3000/api/cron/retry-deliveries', {
        method: 'POST',
        headers: { Authorization: 'Bearer cron-secret-value' },
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      claimed: 3,
      sent: 1,
      failed: 1,
      skipped: 1,
    });

    expect(tokenInserts).toHaveLength(2);
    expect(tokenRotations).toHaveLength(2);
    expect(
      deliveryUpdates.find((u) => u.id === 'del-ok')?.payload,
    ).toMatchObject({
      status: 'sent',
      provider_message_id: 're_retry_ok',
      next_retry_at: null,
    });
    expect(
      deliveryUpdates.find((u) => u.id === 'del-suppressed')?.payload,
    ).toMatchObject({
      status: 'failed',
      last_error: 'lead_not_active',
      next_retry_at: null,
    });
    expect(
      deliveryUpdates.find((u) => u.id === 'del-cap')?.payload,
    ).toMatchObject({
      status: 'failed',
      last_error: 'Permanent SMTP failure',
      next_retry_at: null,
    });
    expect(mockSendPlannerLinkEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'active@example.com',
        idempotencyKey: 'welcome:lead-active:tok-old:attempt:2',
      }),
    );
  });
});
