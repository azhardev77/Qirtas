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
      if (insertErr.code !== '23505') {
        return NextResponse.json(
          { error: 'webhook_storage_failed' },
          { status: 500 },
        );
      }

      // On duplicate event_id, skip only if a previous attempt completed processing.
      const { data: existingEvent, error: existingEventErr } = await admin
        .from('webhook_events')
        .select('processed_at')
        .eq('provider', 'resend')
        .eq('event_id', svixId)
        .maybeSingle();

      if (existingEventErr || !existingEvent) {
        return NextResponse.json(
          { error: 'webhook_storage_failed' },
          { status: 500 },
        );
      }

      if (existingEvent.processed_at !== null) {
        return NextResponse.json({ ok: true, duplicate: true });
      }
    }

    const nextStatus = EVENT_TO_DELIVERY_STATUS[event.type];
    if (nextStatus && isEmailEvent(event)) {
      const emailId = event.data.email_id;
      const { data: existingDelivery, error: deliveryLookupErr } = await admin
        .from('email_deliveries')
        .select('id, lead_id, status')
        .eq('provider_message_id', emailId)
        .maybeSingle();

      if (deliveryLookupErr) {
        return NextResponse.json(
          { error: 'webhook_processing_failed' },
          { status: 500 },
        );
      }

      // Race protection: if delivery row isn't linked to provider_message_id yet,
      // leave processed_at NULL and return 500 so Resend retries.
      if (!existingDelivery) {
        return NextResponse.json(
          { error: 'delivery_not_found_retry' },
          { status: 500 },
        );
      }

      const currentRank = DELIVERY_STATUS_RANK[existingDelivery.status] ?? 0;
      const nextRank = DELIVERY_STATUS_RANK[nextStatus] ?? 0;
      if (nextRank >= currentRank) {
        const { error: updErr } = await admin
          .from('email_deliveries')
          .update({ status: nextStatus })
          .eq('id', existingDelivery.id);
        if (updErr) {
          return NextResponse.json(
            { error: 'webhook_processing_failed' },
            { status: 500 },
          );
        }
      }

      if (event.type === 'email.bounced' || event.type === 'email.complained') {
        const targetLeadStatus =
          event.type === 'email.complained' ? 'complained' : 'bounced';
        const allowedFrom =
          targetLeadStatus === 'complained'
            ? ['active', 'unsubscribed', 'bounced']
            : ['active', 'unsubscribed'];

        const { error: leadUpdErr } = await admin
          .from('leads')
          .update({ status: targetLeadStatus })
          .eq('id', existingDelivery.lead_id)
          .in('status', allowedFrom);
        if (leadUpdErr) {
          return NextResponse.json(
            { error: 'webhook_processing_failed' },
            { status: 500 },
          );
        }
      }
    }

    const { error: stampErr } = await admin
      .from('webhook_events')
      .update({ processed_at: new Date().toISOString() })
      .eq('provider', 'resend')
      .eq('event_id', svixId);

    if (stampErr) {
      return NextResponse.json(
        { error: 'webhook_processing_failed' },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'webhook_processing_failed' },
      { status: 500 },
    );
  }
}
