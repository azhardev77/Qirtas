import { NextResponse } from 'next/server';
import { z } from 'zod';
import { FEEDBACK_TOPICS } from '@/lib/feedback-topics';
import { extractClientIp, limitFeedback } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { applyVisitorCookie, getOrCreateVisitorIdentity } from '@/lib/visitor';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const feedbackSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine((v) => v === null || z.email().max(254).safeParse(v).success, {
      message: 'Please enter a valid email address or leave it blank.',
    }),
  topic: z.enum(FEEDBACK_TOPICS),
  message: z.string().trim().min(5).max(2000),
  turnstileToken: z.string().optional(),
});

const SPAM_PATTERN = /(https?:\/\/|www\.|<[^>]+>|[<>])/i;

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = feedbackSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (
    SPAM_PATTERN.test(parsed.data.name) ||
    SPAM_PATTERN.test(parsed.data.message)
  ) {
    return NextResponse.json(
      {
        error: 'plain_text_only',
        message:
          'Please keep your message in plain text without links (http/www) or HTML tags.',
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const ip = extractClientIp(request);
    const { visitorHash, cookieToSet } = await getOrCreateVisitorIdentity();
    const limitRes = await limitFeedback(ip, visitorHash);
    if (!limitRes.success) {
      return NextResponse.json(
        { error: 'rate_limited' },
        { status: 429, headers: NO_STORE_HEADERS },
      );
    }

    const turnstileOk = await verifyTurnstileToken(
      parsed.data.turnstileToken,
      ip,
    );
    if (!turnstileOk) {
      return NextResponse.json(
        { error: 'verification_failed' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    const admin = createAdminClient();
    const { error } = await admin.from('feedback_messages').insert({
      name: parsed.data.name,
      email: parsed.data.email,
      topic: parsed.data.topic,
      message: parsed.data.message,
      visitor_hash: visitorHash,
      status: 'new',
    });

    if (error) {
      return NextResponse.json(
        { error: 'unavailable' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const response = NextResponse.json(
      {
        ok: true,
        message: 'Shukriya! Aapka message receive ho gaya hai.',
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
    applyVisitorCookie(response, cookieToSet, request.url);
    return response;
  } catch {
    return NextResponse.json(
      { error: 'unavailable' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
