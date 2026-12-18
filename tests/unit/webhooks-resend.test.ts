import { createHmac, randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateAdminClient = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}));

const secretBytes = randomBytes(24);
const WEBHOOK_SECRET = `whsec_${secretBytes.toString('base64')}`;

function signSvix(payload: string, id: string, timestamp: string): string {
  const toSign = `${id}.${timestamp}.${payload}`;
  const sig = createHmac('sha256', secretBytes).update(toSign).digest('base64');
  return `v1,${sig}`;
}

function makeSignedRequest(payload: string, id: string): Request {
  const ts = String(Math.floor(Date.now() / 1000));
  return new Request('http://localhost:3000/api/webhooks/resend', {
    method: 'POST',
    headers: {
      'svix-id': id,
      'svix-timestamp': ts,
      'svix-signature': signSvix(payload, id, ts),
    },
    body: payload,
  });
}

function makeFakeWebhookAdmin(options?: {
  duplicateEvent?: boolean;
  existingProcessedAt?: string | null;
  delivery?: { id: string; lead_id: string; status: string } | null;
}) {
  const deliveryUpdates: Array<Record<string, unknown>> = [];
  const leadUpdates: Array<Record<string, unknown>> = [];
  const eventUpdates: Array<Record<string, unknown>> = [];

  const client = {
    from(table: string) {
      if (table === 'webhook_events') {
        return {
          insert: async () => ({
            error: options?.duplicateEvent ? { code: '23505' } : null,
          }),
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { processed_at: options?.existingProcessedAt ?? null },
                  error: null,
                }),
              }),
            }),
          }),
          update(payload: Record<string, unknown>) {
            eventUpdates.push(payload);
            return {
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            };
          },
        };
      }
      if (table === 'email_deliveries') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: options?.delivery ?? null,
                error: null,
              }),
            }),
          }),
          update(payload: Record<string, unknown>) {
            deliveryUpdates.push(payload);
            return {
              eq: async () => ({ error: null }),
            };
          },
        };
      }
      if (table === 'leads') {
        return {
          update(payload: Record<string, unknown>) {
            leadUpdates.push(payload);
            return {
              eq: () => ({
                in: async () => ({ error: null }),
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { client, deliveryUpdates, leadUpdates, eventUpdates };
}

describe('POST /api/webhooks/resend', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');
    vi.stubEnv('RESEND_WEBHOOK_SECRET', WEBHOOK_SECRET);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('rejects missing headers (400) and invalid signatures (401)', async () => {
    const { POST } = await import('@/app/api/webhooks/resend/route');

    const missing = await POST(
      new Request('http://localhost:3000/api/webhooks/resend', {
        method: 'POST',
        body: '{}',
      }),
    );
    expect(missing.status).toBe(400);

    const bad = await POST(
      new Request('http://localhost:3000/api/webhooks/resend', {
        method: 'POST',
        headers: {
          'svix-id': 'msg_1',
          'svix-timestamp': String(Math.floor(Date.now() / 1000)),
          'svix-signature': 'v1,invalid',
        },
        body: '{}',
      }),
    );
    expect(bad.status).toBe(401);
  });

  it('returns 200 idempotently only when duplicate event already has processed_at', async () => {
    const fake = makeFakeWebhookAdmin({
      duplicateEvent: true,
      existingProcessedAt: new Date().toISOString(),
    });
    mockCreateAdminClient.mockReturnValue(fake.client);

    const payload = JSON.stringify({
      type: 'email.delivered',
      created_at: new Date().toISOString(),
      data: {
        email_id: 're_123',
        message_id: 'smtp_123',
        from: 'noreply@qirtas.test',
        to: ['user@example.com'],
        subject: 'Your Qirtas Planner Download Link',
        created_at: new Date().toISOString(),
      },
    });

    const { POST } = await import('@/app/api/webhooks/resend/route');
    const res = await POST(makeSignedRequest(payload, 'msg_dup_done'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, duplicate: true });
    expect(fake.deliveryUpdates).toHaveLength(0);
    expect(fake.leadUpdates).toHaveLength(0);
  });

  it('re-processes duplicate event when processed_at is NULL', async () => {
    const fake = makeFakeWebhookAdmin({
      duplicateEvent: true,
      existingProcessedAt: null,
      delivery: { id: 'del-1', lead_id: 'lead-1', status: 'sent' },
    });
    mockCreateAdminClient.mockReturnValue(fake.client);

    const payload = JSON.stringify({
      type: 'email.delivered',
      created_at: new Date().toISOString(),
      data: {
        email_id: 're_replay_1',
        message_id: 'smtp_replay_1',
        from: 'noreply@qirtas.test',
        to: ['user@example.com'],
        subject: 'Your Qirtas Planner Download Link',
        created_at: new Date().toISOString(),
      },
    });

    const { POST } = await import('@/app/api/webhooks/resend/route');
    const res = await POST(makeSignedRequest(payload, 'msg_dup_unprocessed'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fake.deliveryUpdates).toEqual([{ status: 'delivered' }]);
    expect(fake.eventUpdates).toHaveLength(1);
    expect(typeof fake.eventUpdates[0].processed_at).toBe('string');
  });

  it('returns 500 and leaves processed_at NULL when email_deliveries row is not found', async () => {
    const fake = makeFakeWebhookAdmin({ delivery: null });
    mockCreateAdminClient.mockReturnValue(fake.client);

    const payload = JSON.stringify({
      type: 'email.delivered',
      created_at: new Date().toISOString(),
      data: {
        email_id: 're_race_1',
        message_id: 'smtp_race_1',
        from: 'noreply@qirtas.test',
        to: ['user@example.com'],
        subject: 'Your Qirtas Planner Download Link',
        created_at: new Date().toISOString(),
      },
    });

    const { POST } = await import('@/app/api/webhooks/resend/route');
    const res = await POST(makeSignedRequest(payload, 'msg_race'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'delivery_not_found_retry' });
    expect(fake.eventUpdates).toHaveLength(0);
    expect(fake.deliveryUpdates).toHaveLength(0);
  });

  it('updates delivery status and suppresses lead on email.bounced', async () => {
    const fake = makeFakeWebhookAdmin({
      delivery: { id: 'del-1', lead_id: 'lead-1', status: 'sent' },
    });
    mockCreateAdminClient.mockReturnValue(fake.client);

    const payload = JSON.stringify({
      type: 'email.bounced',
      created_at: new Date().toISOString(),
      data: {
        email_id: 're_bounce_1',
        message_id: 'smtp_bounce_1',
        from: 'noreply@qirtas.test',
        to: ['bounce@example.com'],
        subject: 'Your Qirtas Planner Download Link',
        created_at: new Date().toISOString(),
        bounce: { message: 'Mailbox unavailable' },
      },
    });

    const { POST } = await import('@/app/api/webhooks/resend/route');
    const res = await POST(makeSignedRequest(payload, 'msg_bounce'));
    expect(res.status).toBe(200);
    expect(fake.deliveryUpdates).toEqual([{ status: 'bounced' }]);
    expect(fake.leadUpdates).toEqual([{ status: 'bounced' }]);
    expect(fake.eventUpdates).toHaveLength(1);
    expect(typeof fake.eventUpdates[0].processed_at).toBe('string');
  });
});
