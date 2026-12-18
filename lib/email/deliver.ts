import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/database.types';
import {
  DEFAULT_PLANNER_ASSET,
  DOWNLOAD_TOKEN_MAX_DOWNLOADS,
  DOWNLOAD_TOKEN_TTL_MS,
} from '@/lib/planner-files';
import { buildDownloadPageUrl, generateToken, hashToken } from '@/lib/tokens';
import {
  computeNextRetryAt,
  sendPlannerLinkEmail,
  truncateErrorMessage,
} from '@/lib/email';

type AdminClient = SupabaseClient<Database>;
type EmailDeliveryRow = Database['public']['Tables']['email_deliveries']['Row'];

export type DeliveryOutcome =
  | { status: 'sent'; providerMessageId: string }
  | { status: 'failed'; error: string }
  | { status: 'skipped'; reason: string };

export async function createPlannerToken(
  admin: AdminClient,
  leadId: string,
  options?: { rotatePrevious?: boolean },
): Promise<{ tokenId: string; rawToken: string }> {
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + DOWNLOAD_TOKEN_TTL_MS,
  ).toISOString();

  const { data: created, error } = await admin
    .from('download_tokens')
    .insert({
      lead_id: leadId,
      token_hash: tokenHash,
      asset_key: DEFAULT_PLANNER_ASSET.key,
      max_downloads: DOWNLOAD_TOKEN_MAX_DOWNLOADS,
      expires_at: expiresAt,
    })
    .select('id')
    .single();

  if (error || !created) {
    throw new Error(
      `Failed to create download token: ${error?.message ?? 'unknown'}`,
    );
  }

  if (options?.rotatePrevious) {
    const nowIso = now.toISOString();
    await admin
      .from('download_tokens')
      .update({ expires_at: nowIso })
      .eq('lead_id', leadId)
      .eq('asset_key', DEFAULT_PLANNER_ASSET.key)
      .neq('id', created.id)
      .gt('expires_at', nowIso);
  }

  return { tokenId: created.id, rawToken };
}

export async function issueInitialPlannerDelivery(
  admin: AdminClient,
  input: {
    leadId: string;
    email: string;
    idempotencyPrefix: 'welcome' | 'resend';
  },
): Promise<DeliveryOutcome> {
  const { tokenId, rawToken } = await createPlannerToken(admin, input.leadId);
  const idempotencyKey = `${input.idempotencyPrefix}:${input.leadId}:${tokenId}`;

  const { data: delivery, error: insErr } = await admin
    .from('email_deliveries')
    .insert({
      lead_id: input.leadId,
      idempotency_key: idempotencyKey,
      template: 'planner-link',
      status: 'queued',
      attempts: 1,
      max_attempts: 5,
    })
    .select('id')
    .single();

  if (insErr || !delivery) {
    throw new Error(
      `Failed to record email delivery: ${insErr?.message ?? 'unknown'}`,
    );
  }

  try {
    const result = await sendPlannerLinkEmail({
      to: input.email,
      downloadUrl: buildDownloadPageUrl(rawToken),
      idempotencyKey,
    });

    await admin
      .from('email_deliveries')
      .update({
        status: 'sent',
        provider_message_id: result.providerMessageId,
        next_retry_at: null,
        last_error: null,
      })
      .eq('id', delivery.id);

    return { status: 'sent', providerMessageId: result.providerMessageId };
  } catch (err) {
    const message = truncateErrorMessage(err);
    await admin
      .from('email_deliveries')
      .update({
        status: 'failed',
        last_error: message,
        next_retry_at: computeNextRetryAt(1),
      })
      .eq('id', delivery.id);

    return { status: 'failed', error: message };
  }
}

export async function retryClaimedDelivery(
  admin: AdminClient,
  row: EmailDeliveryRow,
): Promise<DeliveryOutcome> {
  const { data: lead, error: leadErr } = await admin
    .from('leads')
    .select('id, email, status')
    .eq('id', row.lead_id)
    .maybeSingle();

  if (leadErr) {
    const message = truncateErrorMessage(leadErr.message);
    await admin
      .from('email_deliveries')
      .update({
        status: 'failed',
        last_error: message,
        next_retry_at:
          row.attempts >= row.max_attempts
            ? null
            : computeNextRetryAt(row.attempts),
      })
      .eq('id', row.id);
    return { status: 'failed', error: message };
  }

  if (!lead || lead.status !== 'active') {
    await admin
      .from('email_deliveries')
      .update({
        status: 'failed',
        last_error: 'lead_not_active',
        next_retry_at: null,
      })
      .eq('id', row.id);
    return { status: 'skipped', reason: 'lead_not_active' };
  }

  try {
    // Rotate to a fresh token because plaintext tokens are never stored in the database.
    const { rawToken } = await createPlannerToken(admin, lead.id, {
      rotatePrevious: true,
    });
    const attemptKey = `${row.idempotency_key}:attempt:${row.attempts}`;
    const result = await sendPlannerLinkEmail({
      to: lead.email,
      downloadUrl: buildDownloadPageUrl(rawToken),
      idempotencyKey: attemptKey,
    });

    await admin
      .from('email_deliveries')
      .update({
        status: 'sent',
        provider_message_id: result.providerMessageId,
        next_retry_at: null,
        last_error: null,
      })
      .eq('id', row.id);

    return { status: 'sent', providerMessageId: result.providerMessageId };
  } catch (err) {
    const message = truncateErrorMessage(err);
    await admin
      .from('email_deliveries')
      .update({
        status: 'failed',
        last_error: message,
        next_retry_at:
          row.attempts >= row.max_attempts
            ? null
            : computeNextRetryAt(row.attempts),
      })
      .eq('id', row.id);

    return { status: 'failed', error: message };
  }
}
