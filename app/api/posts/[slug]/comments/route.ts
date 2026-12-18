import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractClientIp, limitPostComment } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { applyVisitorCookie, getOrCreateVisitorIdentity } from '@/lib/visitor';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const commentSchema = z.object({
  displayName: z.string().trim().min(1).max(50),
  body: z.string().trim().min(2).max(600),
  turnstileToken: z.string().optional(),
});

const SPAM_PATTERN = /(https?:\/\/|www\.|<[^>]+>|[<>])/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return NextResponse.json(
      { error: 'invalid_slug' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = commentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (
    SPAM_PATTERN.test(parsed.data.displayName) ||
    SPAM_PATTERN.test(parsed.data.body)
  ) {
    return NextResponse.json(
      { error: 'plain_text_only' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const ip = extractClientIp(request);
    const { visitorHash, cookieToSet } = await getOrCreateVisitorIdentity();
    const limitRes = await limitPostComment(ip, visitorHash);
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
    const { data: post, error: postErr } = await admin
      .from('planner_posts')
      .select('id')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle();

    if (postErr) {
      return NextResponse.json(
        { error: 'db_error' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    if (!post) {
      return NextResponse.json(
        { error: 'not_found' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const { error: insertErr } = await admin.from('post_comments').insert({
      post_id: post.id,
      display_name: parsed.data.displayName,
      body: parsed.data.body,
      visitor_hash: visitorHash,
      status: 'pending',
    });

    if (insertErr) {
      return NextResponse.json(
        { error: 'db_error' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const response = NextResponse.json(
      {
        ok: true,
        status: 'pending',
        message: 'Shukriya! Aapka comment review ke baad show hoga.',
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
