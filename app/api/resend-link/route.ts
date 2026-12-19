import { NextResponse } from 'next/server';
import { z } from 'zod';
import { serverEnv } from '@/lib/env';
import { issueInitialPlannerDelivery } from '@/lib/email/deliver';
import { extractClientIp, limitResendLink } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstileToken } from '@/lib/turnstile';

const resendSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  turnstileToken: z.string().trim().min(1).optional(),
});

const GENERIC_SUCCESS = {
  ok: true,
  message: 'If an eligible account exists, a new download link has been sent.',
};

export async function POST(request: Request) {
  if (serverEnv.EMAIL_DRIVER === 'off') {
    return NextResponse.json(
      { error: 'email_disabled' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = resendSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const { email, turnstileToken } = parsed.data;
  const ip = extractClientIp(request);

  try {
    const rate = await limitResendLink(ip, email);
    if (!rate.success) {
      return NextResponse.json(
        { error: 'rate_limited' },
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const turnstileOk = await verifyTurnstileToken(turnstileToken, ip);
    if (!turnstileOk) {
      return NextResponse.json(
        { error: 'verification_failed' },
        { status: 403 },
      );
    }
  } catch {
    return NextResponse.json({ error: 'service_unavailable' }, { status: 503 });
  }

  try {
    const admin = createAdminClient();
    const { data: lead, error: lookupErr } = await admin
      .from('leads')
      .select('id, email, status')
      .eq('email', email)
      .maybeSingle();

    if (lookupErr) {
      return NextResponse.json(
        { error: 'service_unavailable' },
        { status: 503 },
      );
    }

    if (lead && lead.status === 'active') {
      await issueInitialPlannerDelivery(admin, {
        leadId: lead.id,
        email: lead.email,
        idempotencyPrefix: 'resend',
      });
    }

    return NextResponse.json(GENERIC_SUCCESS, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'service_unavailable' }, { status: 503 });
  }
}
