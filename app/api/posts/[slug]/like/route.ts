import { NextResponse } from 'next/server';
import { extractClientIp, limitPostLike } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { applyVisitorCookie, getOrCreateVisitorIdentity } from '@/lib/visitor';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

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

  try {
    const ip = extractClientIp(request);
    const { visitorHash, cookieToSet } = await getOrCreateVisitorIdentity();
    const limitRes = await limitPostLike(ip, visitorHash);
    if (!limitRes.success) {
      return NextResponse.json(
        { error: 'rate_limited' },
        { status: 429, headers: NO_STORE_HEADERS },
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

    const { data: rows, error: rpcErr } = await admin.rpc('toggle_post_like', {
      p_post_id: post.id,
      p_visitor_hash: visitorHash,
    });

    if (rpcErr) {
      return NextResponse.json(
        { error: 'db_error' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const result = Array.isArray(rows) ? rows[0] : undefined;
    if (!result) {
      return NextResponse.json(
        { error: 'not_found' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const response = NextResponse.json(
      { ok: true, liked: result.liked, likesCount: result.likes_count },
      { headers: NO_STORE_HEADERS },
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
