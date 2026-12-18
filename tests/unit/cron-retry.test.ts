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

  it('expires prior tokens ONLY after send succeeds, never on failure, and skips superseded rows', async () => {
    const callOrder: string[] = [];
    const expiredForLeads: string[] = [];
    const deliveryUpdates: Array<{
      id: string;
      payload: Record<string, unknown>;
    }> = [];

    const now = new Date().toISOString();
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
        created_at: now,
        updated_at: now,
      },
      {
        id: 'del-superseded',
        lead_id: 'lead-newer',
        idempotency_key: 'welcome:lead-newer:tok-old',
        provider_message_id: null,
        template: 'planner-link',
        status: 'sending',
        attempts: 2,
        max_attempts: 5,
        next_retry_at: null,
        last_error: null,
        created_at: now,
        updated_at: now,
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
        created_at: now,
        updated_at: now,
      },
      {
        id: 'del-fail',
        lead_id: 'lead-fail',
        idempotency_key: 'welcome:lead-fail:tok-old',
        provider_message_id: null,
        template: 'planner-link',
        status: 'sending',
        attempts: 5,
        max_attempts: 5,
        next_retry_at: null,
        last_error: null,
        created_at: now,
        updated_at: now,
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
      'lead-newer': {
        id: 'lead-newer',
        email: 'newer@example.com',
        status: 'active',
      },
      'lead-bounced': {
        id: 'lead-bounced',
        email: 'bounced@example.com',
        status: 'bounced',
      },
      'lead-fail': {
        id: 'lead-fail',
        email: 'fail@example.com',
        status: 'active',
      },
    };

    mockSendPlannerLinkEmail.mockImplementation(
      async ({ to }: { to: string }) => {
        if (to === 'active@example.com') {
          callOrder.push('send-email:active');
          return { providerMessageId: 're_retry_ok', mode: 'resend' };
        }
        throw new Error('Permanent SMTP failure');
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
        if (table === 'email_deliveries') {
          return {
            select: () => ({
              eq: (_c1: string, leadId: string) => ({
                eq: () => ({
                  in: () => ({
                    gt: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({
                          data:
                            leadId === 'lead-newer' ? { id: 'del-new' } : null,
                          error: null,
                        }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
            update(payload: Record<string, unknown>) {
              return {
                eq: async (_col: string, id: string) => {
                  if (id === 'del-ok') callOrder.push('update-delivery:active');
                  deliveryUpdates.push({ id, payload });
                  return { error: null };
                },
              };
            },
          };
        }
        if (table === 'download_tokens') {
          return {
            insert(payload: Record<string, unknown>) {
              if (payload.lead_id === 'lead-active') {
                callOrder.push('insert-token:active');
              }
              return {
                select: () => ({
                  single: async () => ({
                    data: { id: `tok-new-${String(payload.lead_id)}` },
                    error: null,
                  }),
                }),
              };
            },
            update() {
              return {
                eq: (_c1: string, leadId: string) => {
                  if (leadId === 'lead-active') {
                    callOrder.push('expire-previous:active');
                  }
                  expiredForLeads.push(leadId);
                  return {
                    eq: () => ({
                      neq: () => ({
                        gt: async () => ({ error: null }),
                      }),
                    }),
                  };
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
    expect(await res.json()).toEqual({
      ok: true,
      claimed: 4,
      sent: 1,
      failed: 1,
      skipped: 2,
    });

    // Strict ordering: insert -> send -> mark sent -> expire previous tokens
    expect(callOrder).toEqual([
      'insert-token:active',
      'send-email:active',
      'update-delivery:active',
      'expire-previous:active',
    ]);

    // Never expired tokens for failed, superseded, or suppressed deliveries
    expect(expiredForLeads).toEqual(['lead-active']);

    expect(
      deliveryUpdates.find((u) => u.id === 'del-superseded')?.payload,
    ).toMatchObject({
      status: 'failed',
      attempts: 5,
      last_error: 'superseded_by_newer_delivery',
      next_retry_at: null,
    });
    expect(
      deliveryUpdates.find((u) => u.id === 'del-suppressed')?.payload,
    ).toMatchObject({
      status: 'failed',
      attempts: 5,
      last_error: 'lead_not_active',
      next_retry_at: null,
    });
    expect(
      deliveryUpdates.find((u) => u.id === 'del-fail')?.payload,
    ).toMatchObject({
      status: 'failed',
      last_error: 'Permanent SMTP failure',
      next_retry_at: null,
    });
  });
});
