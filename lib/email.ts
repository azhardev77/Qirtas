import 'server-only';
import { randomUUID } from 'node:crypto';
import { render } from '@react-email/components';
import { Resend, type WebhookEventPayload } from 'resend';
import { PlannerLinkEmail } from '@/emails/planner-link';
import { requireEnv, serverEnv } from '@/lib/env';
import {
  DEFAULT_PLANNER_ASSET,
  DOWNLOAD_TOKEN_MAX_DOWNLOADS,
} from '@/lib/planner-files';

export const PLANNER_LINK_SUBJECT = 'Your Qirtas Planner Download Link';

export type SendPlannerLinkInput = {
  to: string;
  downloadUrl: string;
  idempotencyKey: string;
};

export type SendPlannerLinkResult = {
  providerMessageId: string;
  mode: 'resend' | 'dev-log';
};

export type ResendWebhookHeaders = {
  id: string;
  timestamp: string;
  signature: string;
};

export async function sendPlannerLinkEmail({
  to,
  downloadUrl,
  idempotencyKey,
}: SendPlannerLinkInput): Promise<SendPlannerLinkResult> {
  const apiKey = serverEnv.RESEND_API_KEY;

  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Email sender misconfigured: RESEND_API_KEY is required in production.',
      );
    }
    const devId = `dev-${randomUUID()}`;
    console.info(
      `[email:dev-log] (NOT sent via SMTP/Mailpit) id=${devId} to=${to} subject="${PLANNER_LINK_SUBJECT}" downloadUrl=${downloadUrl}`,
    );
    return { providerMessageId: devId, mode: 'dev-log' };
  }

  const from = requireEnv('RESEND_FROM_EMAIL');
  const resend = new Resend(apiKey);
  const element = PlannerLinkEmail({
    downloadUrl,
    plannerTitle: DEFAULT_PLANNER_ASSET.title,
    expiresInDays: 7,
    maxDownloads: DOWNLOAD_TOKEN_MAX_DOWNLOADS,
  });

  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  const { data, error } = await resend.emails.send(
    {
      from,
      to: [to],
      subject: PLANNER_LINK_SUBJECT,
      html,
      text,
    },
    { idempotencyKey },
  );

  if (error || !data?.id) {
    throw new Error(
      `Resend send failed: ${error?.message ?? 'missing provider message id'}`,
    );
  }

  return { providerMessageId: data.id, mode: 'resend' };
}

export function verifyResendWebhook(
  rawBody: string,
  headers: ResendWebhookHeaders,
): WebhookEventPayload {
  const webhookSecret = requireEnv('RESEND_WEBHOOK_SECRET');
  const resend = new Resend(serverEnv.RESEND_API_KEY ?? 'webhook-verify-only');
  return resend.webhooks.verify({
    payload: rawBody,
    headers,
    webhookSecret,
  });
}

export function computeNextRetryAt(
  attempt: number,
  nowMs = Date.now(),
): string {
  const baseMs = 60_000;
  const maxMs = 60 * 60_000;
  const delayMs = Math.min(baseMs * 2 ** Math.max(attempt - 1, 0), maxMs);
  return new Date(nowMs + delayMs).toISOString();
}

export function truncateErrorMessage(error: unknown, maxLength = 500): string {
  const message =
    error instanceof Error ? error.message : String(error ?? 'Unknown error');
  return message.slice(0, maxLength);
}
