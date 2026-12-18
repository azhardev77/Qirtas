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
): Promise<{ tokenId: string; rawToken: string }> {
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + DOWNLOAD_TOKEN_TTL_MS).toISOString();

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

  return { tokenId: created.id, rawToken };
}

async function expirePreviousTokens(
  admin: AdminClient,
  leadId: string,
  keepTokenId: string,
  nowIso: string,
): Promise<void> {
  await admin
    .from('download_tokens')
    .update({ expires_at: nowIso })
    .eq('lead_id', leadId)
    .eq('asset_key', DEFAULT_PLANNER_ASSET.key)
    .neq('id', keepTokenId)
    .gt('expires_at', nowIso);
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
        attempts: row.max_attempts,
        last_error: 'lead_not_active',
        next_retry_at: null,
      })
      .eq('id', row.id);
    return { status: 'skipped', reason: 'lead_not_active' };
  }

  // If a newer delivery for the same lead/template already succeeded, move this row
  // terminally out of 'sending' without expiring newer tokens or re-sending.
  const { data: newerDelivered, error: newerErr } = await admin
    .from('email_deliveries')
    .select('id')
    .eq('lead_id', lead.id)
    .eq('template', row.template)
    .in('status', ['sent', 'delivered'])
    .gt('created_at', row.created_at)
    .limit(1)
    .maybeSingle();

  if (newerErr) {
    const message = truncateErrorMessage(newerErr.message);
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

  if (newerDelivered) {
    await admin
      .from('email_deliveries')
      .update({
        status: 'failed',
        attempts: row.max_attempts,
        last_error: 'superseded_by_newer_delivery',
        next_retry_at: null,
      })
      .eq('id', row.id);
    return { status: 'skipped', reason: 'superseded_by_newer_delivery' };
  }

  try {
    // Rotate to a fresh token because plaintext tokens are never stored in the database.
    // Do NOT expire previous unexpired tokens until AFTER sendPlannerLinkEmail succeeds.
    const { tokenId, rawToken } = await createPlannerToken(admin, lead.id);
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

    await expirePreviousTokens(
      admin,
      lead.id,
      tokenId,
      new Date().toISOString(),
    );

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
