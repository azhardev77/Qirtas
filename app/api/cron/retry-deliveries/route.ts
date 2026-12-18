import { NextResponse } from 'next/server';
import { retryClaimedDelivery } from '@/lib/email/deliver';
import { requireEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/tokens';

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function handleRetryDeliveries(request: Request) {
  let expectedSecret: string;
  try {
    expectedSecret = requireEnv('CRON_SECRET');
  } catch {
    return NextResponse.json({ error: 'cron_unavailable' }, { status: 503 });
  }

  const provided = extractBearerToken(request);
  if (!provided || !safeEqual(provided, expectedSecret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: claimed, error } = await admin.rpc('claim_retry_deliveries', {
      p_limit: 10,
    });

    if (error) {
      return NextResponse.json(
        { error: 'retry_claim_failed' },
        { status: 500 },
      );
    }

    const rows = Array.isArray(claimed) ? claimed : [];
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const row of rows) {
      const outcome = await retryClaimedDelivery(admin, row);
      if (outcome.status === 'sent') sent += 1;
      else if (outcome.status === 'failed') failed += 1;
      else skipped += 1;
    }

    return NextResponse.json(
      { ok: true, claimed: rows.length, sent, failed, skipped },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'retry_run_failed' }, { status: 500 });
  }
}

export const GET = handleRetryDeliveries;
export const POST = handleRetryDeliveries;
