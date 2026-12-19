import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { render } from '@react-email/components';
import { Resend, type WebhookEventPayload } from 'resend';
import { PlannerLinkEmail } from '@/emails/planner-link';
import { requireEnv, serverEnv } from '@/lib/env';
import { assertLocalDriverAllowed } from '@/lib/local-mode';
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
  mode: 'resend' | 'local-file';
};

export type ResendWebhookHeaders = {
  id: string;
  timestamp: string;
  signature: string;
};

export class EmailDisabledError extends Error {
  constructor() {
    super('Email delivery is disabled (EMAIL_DRIVER=off).');
    this.name = 'EmailDisabledError';
  }
}

export function isEmailEnabled(): boolean {
  return serverEnv.EMAIL_DRIVER !== 'off';
}

export async function sendPlannerLinkEmail({
  to,
  downloadUrl,
  idempotencyKey,
}: SendPlannerLinkInput): Promise<SendPlannerLinkResult> {
  const driver = serverEnv.EMAIL_DRIVER;

  if (driver === 'off') {
    throw new EmailDisabledError();
  }

  if (driver === 'local') {
    assertLocalDriverAllowed('email:local');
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
    const messageId = `local-${randomUUID()}`;
    const timestamp = new Date().toISOString();
    const safePrefix = `${timestamp.replace(/[:.]/g, '-')}-${messageId}`;
    const outboxDir = resolve(process.cwd(), '.local-mail');
    mkdirSync(outboxDir, { recursive: true });

    writeFileSync(join(outboxDir, `${safePrefix}.html`), html, 'utf8');
    writeFileSync(join(outboxDir, `${safePrefix}.txt`), text, 'utf8');
    writeFileSync(
      join(outboxDir, `${safePrefix}.json`),
      JSON.stringify(
        {
          to,
          subject: PLANNER_LINK_SUBJECT,
          messageId,
          timestamp,
          downloadUrl,
          idempotencyKey,
          note: 'Written by EMAIL_DRIVER=local (NOT sent via Resend or Mailpit).',
        },
        null,
        2,
      ),
      'utf8',
    );

    return { providerMessageId: messageId, mode: 'local-file' };
  }

  if (driver === 'resend') {
    const apiKey = requireEnv('RESEND_API_KEY');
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

  throw new Error(
    `Email sender misconfigured: EMAIL_DRIVER must be "local", "resend", or "off" (got "${driver ?? ''}").`,
  );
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
