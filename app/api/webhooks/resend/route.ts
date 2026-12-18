import { NextResponse } from 'next/server';
import type { WebhookEventPayload } from 'resend';
import { verifyResendWebhook } from '@/lib/email';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/database.types';

type DeliveryStatus =
  Database['public']['Tables']['email_deliveries']['Row']['status'];

const EVENT_TO_DELIVERY_STATUS: Record<string, DeliveryStatus> = {
  'email.sent': 'sent',
  'email.delivered': 'delivered',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  'email.failed': 'failed',
};

const DELIVERY_STATUS_RANK: Record<string, number> = {
  queued: 0,
  sending: 1,
  failed: 2,
  sent: 3,
  delivered: 4,
  bounced: 5,
  complained: 6,
};

function isEmailEvent(
  event: WebhookEventPayload,
): event is Extract<
  WebhookEventPayload,
  { data: { email_id: string; to: string[] } }
> {
  return (
    event.type.startsWith('email.') &&
    'email_id' in event.data &&
    typeof event.data.email_id === 'string'
  );
}

export async function POST(request: Request) {
  const svixId = request.headers.get('svix-id')?.trim();
  const svixTimestamp = request.headers.get('svix-timestamp')?.trim();
  const svixSignature = request.headers.get('svix-signature')?.trim();

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json(
      { error: 'missing_signature_headers' },
      { status: 400 },
    );
  }

  const rawBody = await request.text();

  let event: WebhookEventPayload;
  try {
    event = verifyResendWebhook(rawBody, {
      id: svixId,
      timestamp: svixTimestamp,
      signature: svixSignature,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('Missing required environment variable')) {
      return NextResponse.json(
        { error: 'webhook_unavailable' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { error: insertErr } = await admin.from('webhook_events').insert({
      provider: 'resend',
      event_id: svixId,
      event_type: event.type,
      payload: event as unknown as NonNullable<Json>,
    });

    if (insertErr) {
      if (insertErr.code === '23505') {
        return NextResponse.json({ ok: true, duplicate: true });
      }
      return NextResponse.json(
        { error: 'webhook_storage_failed' },
        { status: 500 },
      );
    }

    const nextStatus = EVENT_TO_DELIVERY_STATUS[event.type];
    if (nextStatus && isEmailEvent(event)) {
      const emailId = event.data.email_id;
      const { data: existingDelivery } = await admin
        .from('email_deliveries')
        .select('id, lead_id, status')
        .eq('provider_message_id', emailId)
        .maybeSingle();

      if (existingDelivery) {
        const currentRank = DELIVERY_STATUS_RANK[existingDelivery.status] ?? 0;
        const nextRank = DELIVERY_STATUS_RANK[nextStatus] ?? 0;
        if (nextRank >= currentRank) {
          await admin
            .from('email_deliveries')
            .update({ status: nextStatus })
            .eq('id', existingDelivery.id);
        }
      }

      if (event.type === 'email.bounced' || event.type === 'email.complained') {
        const targetLeadStatus =
          event.type === 'email.complained' ? 'complained' : 'bounced';

        if (existingDelivery) {
          const allowedFrom =
            targetLeadStatus === 'complained'
              ? ['active', 'unsubscribed', 'bounced']
              : ['active', 'unsubscribed'];
          await admin
            .from('leads')
            .update({ status: targetLeadStatus })
            .eq('id', existingDelivery.lead_id)
            .in('status', allowedFrom);
        } else if (Array.isArray(event.data.to) && event.data.to[0]) {
          const normalizedTo = event.data.to[0].trim().toLowerCase();
          const allowedFrom =
            targetLeadStatus === 'complained'
              ? ['active', 'unsubscribed', 'bounced']
              : ['active', 'unsubscribed'];
          await admin
            .from('leads')
            .update({ status: targetLeadStatus })
            .eq('email', normalizedTo)
            .in('status', allowedFrom);
        }
      }
    }

    await admin
      .from('webhook_events')
      .update({ processed_at: new Date().toISOString() })
      .eq('provider', 'resend')
      .eq('event_id', svixId);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'webhook_processing_failed' },
      { status: 500 },
    );
  }
}
