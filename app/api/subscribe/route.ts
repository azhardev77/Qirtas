import { NextResponse } from 'next/server';
import { z } from 'zod';
import { serverEnv } from '@/lib/env';
import { issueInitialPlannerDelivery } from '@/lib/email/deliver';
import { extractClientIp, limitSubscribe } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstileToken } from '@/lib/turnstile';

const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  marketingConsent: z.boolean(),
  consentVersion: z.string().trim().min(1).max(64).optional(),
  turnstileToken: z.string().trim().min(1).optional(),
  source: z.string().trim().min(1).max(100).optional(),
});

const GENERIC_SUCCESS = {
  ok: true,
  message: 'If your email is eligible, your planner link is on the way.',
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

  const parsed = subscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const { email, marketingConsent, consentVersion, turnstileToken, source } =
    parsed.data;
  const ip = extractClientIp(request);

  try {
    const rate = await limitSubscribe(ip, email);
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
    const { data: existing, error: lookupErr } = await admin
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

    let lead = existing;

    if (!lead) {
      const nowIso = new Date().toISOString();
      const { data: inserted, error: insertErr } = await admin
        .from('leads')
        .insert({
          email,
          status: 'active',
          marketing_consent: marketingConsent,
          consent_source: marketingConsent ? 'subscribe_form' : null,
          consent_version: marketingConsent ? (consentVersion ?? null) : null,
          consented_at: marketingConsent ? nowIso : null,
          source: source ?? null,
        })
        .select('id, email, status')
        .single();

      if (insertErr) {
        if (insertErr.code !== '23505') {
          return NextResponse.json(
            { error: 'service_unavailable' },
            { status: 503 },
          );
        }
        const { data: refetched, error: refetchErr } = await admin
          .from('leads')
          .select('id, email, status')
          .eq('email', email)
          .single();
        if (refetchErr || !refetched) {
          return NextResponse.json(
            { error: 'service_unavailable' },
            { status: 503 },
          );
        }
        lead = refetched;
      } else {
        lead = inserted;
      }
    } else if (lead.status === 'active' && marketingConsent) {
      await admin
        .from('leads')
        .update({
          marketing_consent: true,
          consent_source: 'subscribe_form',
          consent_version: consentVersion ?? null,
          consented_at: new Date().toISOString(),
          ...(source ? { source } : {}),
        })
        .eq('id', lead.id);
    }

    // Never re-activate bounced, complained, or unsubscribed leads silently.
    if (lead.status !== 'active') {
      return NextResponse.json(GENERIC_SUCCESS, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    await issueInitialPlannerDelivery(admin, {
      leadId: lead.id,
      email: lead.email,
      idempotencyPrefix: 'welcome',
    });

    return NextResponse.json(GENERIC_SUCCESS, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'service_unavailable' }, { status: 503 });
  }
}
