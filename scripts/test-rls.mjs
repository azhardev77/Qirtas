import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID, createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadDotEnvLocal() {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function getLocalJwtSecret() {
  if (process.env.SUPABASE_JWT_SECRET) {
    return process.env.SUPABASE_JWT_SECRET;
  }
  const raw = execFileSync('supabase', ['status', '-o', 'json'], {
    encoding: 'utf8',
  });
  const parsed = JSON.parse(raw);
  if (!parsed.JWT_SECRET) {
    throw new Error(
      'Could not obtain JWT_SECRET from `supabase status -o json`',
    );
  }
  return parsed.JWT_SECRET;
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function signTestJwt(secret, claims) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      aud: 'authenticated',
      role: 'authenticated',
      iat: now,
      exp: now + 3600,
      ...claims,
    }),
  );
  const signature = createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return `${header}.${payload}.${signature}`;
}

function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

function makeClient(url, apiKey, accessToken) {
  return createClient(url, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    ...(accessToken
      ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } }
      : {}),
  });
}

loadDotEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !anonKey || !serviceRoleKey) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY.',
  );
  process.exit(1);
}

let parsedSupabaseUrl;
try {
  parsedSupabaseUrl = new URL(supabaseUrl);
} catch {
  console.error(`Invalid NEXT_PUBLIC_SUPABASE_URL: ${supabaseUrl}`);
  process.exit(1);
}

const ALLOWED_LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);
if (
  (parsedSupabaseUrl.protocol !== 'http:' &&
    parsedSupabaseUrl.protocol !== 'https:') ||
  !ALLOWED_LOCAL_HOSTNAMES.has(parsedSupabaseUrl.hostname)
) {
  console.error(
    `Refusing to run destructive RLS test script against non-local URL: ${supabaseUrl}`,
  );
  process.exit(1);
}

const jwtSecret = getLocalJwtSecret();
const serviceClient = makeClient(supabaseUrl, serviceRoleKey);
const anonClient = makeClient(supabaseUrl, anonKey);

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`FAIL  ${name}: ${message}`);
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertDenied(error, label) {
  assert(error !== null, `expected ${label} to be denied, but it succeeded`);
  assert(
    error.code === '42501' || /permission denied/i.test(error.message),
    `expected 42501 permission denied for ${label}, got ${error.code}: ${error.message}`,
  );
}

const runId = randomBytes(6).toString('hex');
const createdLeadIds = [];
const createdUserIds = [];
const createdWebhookKeys = [];
const createdPostIds = [];
const createdFeedbackIds = [];

const adminEmail1 = `rls-admin-1-${runId}@example.test`;
const adminEmail2 = `rls-admin-2-${runId}@example.test`;
const userEmail = `rls-user-${runId}@example.test`;
const testPassword = `Tmp-${randomBytes(16).toString('hex')}!`;

const leadEmail = `lead-${runId}@example.test`;
const validTokenHash = sha256Hex(`valid-${runId}`);
const concurrentTokenHash = sha256Hex(`concurrent-${runId}`);
const expiredTokenHash = sha256Hex(`expired-${runId}`);

async function main() {
  // Setup auth users for authenticated aal1 / aal2 tests
  const { data: u1, error: u1Err } = await serviceClient.auth.admin.createUser({
    email: adminEmail1,
    password: testPassword,
    email_confirm: true,
  });
  if (u1Err || !u1.user) throw u1Err ?? new Error('Failed to create admin 1');
  createdUserIds.push(u1.user.id);

  const { data: u2, error: u2Err } = await serviceClient.auth.admin.createUser({
    email: adminEmail2,
    password: testPassword,
    email_confirm: true,
  });
  if (u2Err || !u2.user) throw u2Err ?? new Error('Failed to create admin 2');
  createdUserIds.push(u2.user.id);

  const { data: u3, error: u3Err } = await serviceClient.auth.admin.createUser({
    email: userEmail,
    password: testPassword,
    email_confirm: true,
  });
  if (u3Err || !u3.user) throw u3Err ?? new Error('Failed to create user');
  createdUserIds.push(u3.user.id);

  // Real GoTrue sign-in on a separate client so anonClient stays unauthenticated
  const signInClient = makeClient(supabaseUrl, anonKey);
  const { data: signInData, error: signInErr } =
    await signInClient.auth.signInWithPassword({
      email: adminEmail1,
      password: testPassword,
    });
  if (signInErr || !signInData.session) {
    throw signInErr ?? new Error('Failed to sign in admin 1');
  }
  const aal1Client = makeClient(
    supabaseUrl,
    anonKey,
    signInData.session.access_token,
  );
  const aal2Admin1Client = makeClient(
    supabaseUrl,
    anonKey,
    signTestJwt(jwtSecret, {
      sub: u1.user.id,
      email: adminEmail1,
      aal: 'aal2',
    }),
  );
  const aal2NonAdminClient = makeClient(
    supabaseUrl,
    anonKey,
    signTestJwt(jwtSecret, {
      sub: u3.user.id,
      email: userEmail,
      aal: 'aal2',
    }),
  );

  // Seed rows via service_role
  let leadId = '';
  let deliveryId = '';

  await check('service_role can insert normalized lead', async () => {
    const { data, error } = await serviceClient
      .from('leads')
      .insert({
        email: leadEmail,
        marketing_consent: true,
        consent_source: 'rls_test',
        consent_version: 'v1',
        consented_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    assert(!error && data, error?.message ?? 'no row returned');
    leadId = data.id;
    createdLeadIds.push(leadId);
  });

  await check(
    'service_role rejects duplicate lowercase email (23505)',
    async () => {
      const { error } = await serviceClient.from('leads').insert({
        email: leadEmail,
      });
      assert(
        error && error.code === '23505',
        `expected 23505, got ${error?.code}`,
      );
    },
  );

  await check('service_role rejects mixed-case email (23514)', async () => {
    const { error } = await serviceClient.from('leads').insert({
      email: `MixedCase-${runId}@Example.Test`,
    });
    assert(
      error && error.code === '23514',
      `expected 23514, got ${error?.code}`,
    );
  });

  await check(
    'service_role rejects whitespace-padded email (23514)',
    async () => {
      const { error } = await serviceClient.from('leads').insert({
        email: ` padded-${runId}@example.test `,
      });
      assert(
        error && error.code === '23514',
        `expected 23514, got ${error?.code}`,
      );
    },
  );

  await check(
    'service_role leads updated_at trigger advances on update',
    async () => {
      const { data: before, error: bErr } = await serviceClient
        .from('leads')
        .select('updated_at')
        .eq('id', leadId)
        .single();
      assert(!bErr && before, bErr?.message ?? 'missing lead');
      await new Promise((r) => setTimeout(r, 25));
      const { data: after, error: aErr } = await serviceClient
        .from('leads')
        .update({ source: 'rls_test_update' })
        .eq('id', leadId)
        .select('updated_at')
        .single();
      assert(!aErr && after, aErr?.message ?? 'update failed');
      assert(
        new Date(after.updated_at).getTime() >
          new Date(before.updated_at).getTime(),
        `expected updated_at to advance (${before.updated_at} -> ${after.updated_at})`,
      );
    },
  );

  await check(
    'service_role can insert download_tokens and consume up to max_downloads',
    async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const { error: insErr } = await serviceClient
        .from('download_tokens')
        .insert({
          lead_id: leadId,
          token_hash: validTokenHash,
          asset_key: 'planner/qirtas-free.pdf',
          max_downloads: 2,
          expires_at: future,
        });
      assert(!insErr, insErr?.message);

      const r1 = await serviceClient.rpc('consume_download_token', {
        p_token_hash: validTokenHash,
      });
      assert(!r1.error, r1.error?.message);
      assert(
        Array.isArray(r1.data) && r1.data.length === 1,
        'call 1 expected 1 row',
      );
      assert(
        r1.data[0].download_count === 1,
        'call 1 expected download_count=1',
      );
      assert(
        Boolean(r1.data[0].last_downloaded_at),
        'call 1 expected last_downloaded_at',
      );

      const r2 = await serviceClient.rpc('consume_download_token', {
        p_token_hash: validTokenHash,
      });
      assert(!r2.error, r2.error?.message);
      assert(
        Array.isArray(r2.data) && r2.data.length === 1,
        'call 2 expected 1 row',
      );
      assert(
        r2.data[0].download_count === 2,
        'call 2 expected download_count=2',
      );

      const r3 = await serviceClient.rpc('consume_download_token', {
        p_token_hash: validTokenHash,
      });
      assert(!r3.error, r3.error?.message);
      assert(
        Array.isArray(r3.data) && r3.data.length === 0,
        `call max+1 expected 0 rows, got ${JSON.stringify(r3.data)}`,
      );
    },
  );

  await check(
    'consume_download_token is atomic under concurrent calls',
    async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const { error: insErr } = await serviceClient
        .from('download_tokens')
        .insert({
          lead_id: leadId,
          token_hash: concurrentTokenHash,
          asset_key: 'planner/qirtas-free.pdf',
          max_downloads: 1,
          expires_at: future,
        });
      assert(!insErr, insErr?.message);

      const [a, b] = await Promise.all([
        serviceClient.rpc('consume_download_token', {
          p_token_hash: concurrentTokenHash,
        }),
        serviceClient.rpc('consume_download_token', {
          p_token_hash: concurrentTokenHash,
        }),
      ]);
      assert(!a.error && !b.error, a.error?.message ?? b.error?.message);
      const totalRows = (a.data?.length ?? 0) + (b.data?.length ?? 0);
      assert(
        totalRows === 1,
        `expected exactly 1 winning concurrent consume, got ${totalRows}`,
      );
    },
  );

  await check(
    'consume_download_token returns empty for expired and malformed hashes',
    async () => {
      const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { error: insErr } = await serviceClient
        .from('download_tokens')
        .insert({
          lead_id: leadId,
          token_hash: expiredTokenHash,
          asset_key: 'planner/qirtas-free.pdf',
          max_downloads: 3,
          expires_at: past,
        });
      assert(!insErr, insErr?.message);

      const expiredRes = await serviceClient.rpc('consume_download_token', {
        p_token_hash: expiredTokenHash,
      });
      assert(!expiredRes.error, expiredRes.error?.message);
      assert(
        Array.isArray(expiredRes.data) && expiredRes.data.length === 0,
        'expired token should return 0 rows',
      );

      const badRes = await serviceClient.rpc('consume_download_token', {
        p_token_hash: 'not-a-sha256',
      });
      assert(!badRes.error, badRes.error?.message);
      assert(
        Array.isArray(badRes.data) && badRes.data.length === 0,
        'malformed hash should return 0 rows',
      );
    },
  );

  await check(
    'service_role email_deliveries constraints and updated_at trigger',
    async () => {
      const idemp1 = `idemp-1-${runId}`;
      const idemp2 = `idemp-2-${runId}`;
      const idemp3 = `idemp-3-${runId}`;
      const msgId = `msg-${runId}`;

      const { data: d1, error: d1Err } = await serviceClient
        .from('email_deliveries')
        .insert({
          lead_id: leadId,
          idempotency_key: idemp1,
          provider_message_id: null,
          template: 'welcome-planner',
          status: 'queued',
        })
        .select('id, updated_at')
        .single();
      assert(!d1Err && d1, d1Err?.message ?? 'missing delivery');
      deliveryId = d1.id;

      // Second NULL provider_message_id is allowed
      const { error: d2Err } = await serviceClient
        .from('email_deliveries')
        .insert({
          lead_id: leadId,
          idempotency_key: idemp2,
          provider_message_id: null,
          template: 'welcome-planner',
          status: 'queued',
        });
      assert(!d2Err, d2Err?.message);

      // Duplicate idempotency_key rejected
      const { error: dupIdempErr } = await serviceClient
        .from('email_deliveries')
        .insert({
          lead_id: leadId,
          idempotency_key: idemp1,
          template: 'welcome-planner',
        });
      assert(
        dupIdempErr && dupIdempErr.code === '23505',
        `expected 23505 on duplicate idempotency_key, got ${dupIdempErr?.code}`,
      );

      // Updated_at trigger advances and duplicate non-null provider_message_id rejected
      await new Promise((r) => setTimeout(r, 25));
      const { data: updated, error: updErr } = await serviceClient
        .from('email_deliveries')
        .update({ status: 'sent', provider_message_id: msgId })
        .eq('id', deliveryId)
        .select('updated_at')
        .single();
      assert(!updErr && updated, updErr?.message ?? 'delivery update failed');
      assert(
        new Date(updated.updated_at).getTime() >
          new Date(d1.updated_at).getTime(),
        'email_deliveries updated_at did not advance',
      );

      const { error: dupMsgErr } = await serviceClient
        .from('email_deliveries')
        .insert({
          lead_id: leadId,
          idempotency_key: idemp3,
          provider_message_id: msgId,
          template: 'welcome-planner',
        });
      assert(
        dupMsgErr && dupMsgErr.code === '23505',
        `expected 23505 on duplicate provider_message_id, got ${dupMsgErr?.code}`,
      );
    },
  );

  await check(
    'service_role webhook_events rejects duplicate (provider, event_id)',
    async () => {
      const provider = 'resend';
      const eventId = `evt-${runId}`;
      createdWebhookKeys.push({ provider, event_id: eventId });

      const { error: w1Err } = await serviceClient
        .from('webhook_events')
        .insert({
          provider,
          event_id: eventId,
          event_type: 'email.delivered',
          payload: { test: true },
        });
      assert(!w1Err, w1Err?.message);

      const { error: w2Err } = await serviceClient
        .from('webhook_events')
        .insert({
          provider,
          event_id: eventId,
          event_type: 'email.delivered',
          payload: { test: true },
        });
      assert(
        w2Err && w2Err.code === '23505',
        `expected 23505 on duplicate webhook event, got ${w2Err?.code}`,
      );
    },
  );

  await check(
    'service_role can insert admin_users and rejects non-admin role',
    async () => {
      const { error: a1Err } = await serviceClient.from('admin_users').insert([
        { user_id: u1.user.id, role: 'admin' },
        { user_id: u2.user.id, role: 'admin' },
      ]);
      assert(!a1Err, a1Err?.message);

      const { error: badRoleErr } = await serviceClient
        .from('admin_users')
        .insert({
          user_id: u3.user.id,
          role: 'superadmin',
        });
      assert(
        badRoleErr && badRoleErr.code === '23514',
        `expected 23514 on invalid admin role, got ${badRoleErr?.code}`,
      );
    },
  );

  // All denied operations for anon and authenticated (aal1)
  const allTables = [
    'leads',
    'download_tokens',
    'email_deliveries',
    'webhook_events',
    'admin_users',
  ];

  const writePayloads = {
    leads: { email: `blocked-${randomUUID()}@example.test` },
    download_tokens: {
      lead_id: leadId,
      token_hash: sha256Hex(`blocked-${runId}`),
      asset_key: 'planner/blocked.pdf',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    },
    email_deliveries: {
      lead_id: leadId,
      idempotency_key: `blocked-${randomUUID()}`,
      template: 'welcome-planner',
    },
    webhook_events: {
      provider: 'resend',
      event_id: `blocked-${randomUUID()}`,
      event_type: 'email.delivered',
    },
    admin_users: { user_id: u3.user.id, role: 'admin' },
  };

  const updatePayloads = {
    leads: { status: 'unsubscribed' },
    download_tokens: { asset_key: 'planner/blocked-update.pdf' },
    email_deliveries: { status: 'failed' },
    webhook_events: { event_type: 'email.bounced' },
    admin_users: { role: 'admin' },
  };

  for (const [roleName, client] of [
    ['anon', anonClient],
    ['authenticated(aal1)', aal1Client],
  ]) {
    for (const table of allTables) {
      await check(
        `${roleName} blocked from ${table} (SELECT/INSERT/UPDATE/DELETE)`,
        async () => {
          if (roleName === 'authenticated(aal1)' && table === 'admin_users') {
            const sel = await client.from(table).select('*');
            assert(!sel.error, sel.error?.message);
            assert(
              Array.isArray(sel.data) && sel.data.length === 0,
              `expected 0 rows for aal1 admin_users self-read, got ${sel.data?.length}`,
            );
          } else {
            const sel = await client.from(table).select('*');
            assertDenied(sel.error, `${roleName} SELECT ${table}`);
          }

          const ins = await client.from(table).insert(writePayloads[table]);
          assertDenied(ins.error, `${roleName} INSERT ${table}`);

          const upd = await client
            .from(table)
            .update(updatePayloads[table])
            .eq(table === 'admin_users' ? 'user_id' : 'id', randomUUID());
          assertDenied(upd.error, `${roleName} UPDATE ${table}`);

          const del = await client
            .from(table)
            .delete()
            .eq(table === 'admin_users' ? 'user_id' : 'id', randomUUID());
          assertDenied(del.error, `${roleName} DELETE ${table}`);
        },
      );
    }

    await check(
      `${roleName} blocked from executing consume_download_token`,
      async () => {
        const rpcRes = await client.rpc('consume_download_token', {
          p_token_hash: validTokenHash,
        });
        assertDenied(rpcRes.error, `${roleName} RPC consume_download_token`);
      },
    );

    await check(
      `${roleName} blocked from executing claim_retry_deliveries`,
      async () => {
        const rpcRes = await client.rpc('claim_retry_deliveries', {
          p_limit: 5,
        });
        assertDenied(rpcRes.error, `${roleName} RPC claim_retry_deliveries`);
      },
    );
  }

  // claim_retry_deliveries permissions, filtering, clamping, and concurrency
  await check(
    'service_role claim_retry_deliveries filters, clamps, and is concurrent-safe',
    async () => {
      // Clear earlier email_deliveries rows for this lead so the queue order is deterministic
      const { error: clearErr } = await serviceClient
        .from('email_deliveries')
        .delete()
        .eq('lead_id', leadId);
      assert(
        !clearErr,
        clearErr?.message ?? 'failed clearing prior deliveries',
      );

      const past = new Date(Date.now() - 60_000).toISOString();
      const future = new Date(Date.now() + 3600_000).toISOString();

      const { data: seeded, error: seedErr } = await serviceClient
        .from('email_deliveries')
        .insert([
          {
            lead_id: leadId,
            idempotency_key: `claim-elig-null-${runId}`,
            template: 'planner-link',
            status: 'queued',
            attempts: 0,
            max_attempts: 3,
            next_retry_at: null,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-elig-past-1-${runId}`,
            template: 'planner-link',
            status: 'failed',
            attempts: 1,
            max_attempts: 3,
            next_retry_at: past,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-elig-past-2-${runId}`,
            template: 'planner-link',
            status: 'failed',
            attempts: 1,
            max_attempts: 3,
            next_retry_at: past,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-future-${runId}`,
            template: 'planner-link',
            status: 'failed',
            attempts: 1,
            max_attempts: 3,
            next_retry_at: future,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-exhausted-${runId}`,
            template: 'planner-link',
            status: 'failed',
            attempts: 3,
            max_attempts: 3,
            next_retry_at: past,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-sent-${runId}`,
            template: 'planner-link',
            status: 'sent',
            attempts: 1,
            max_attempts: 3,
            next_retry_at: null,
          },
        ])
        .select('id, idempotency_key');
      assert(
        !seedErr && seeded,
        seedErr?.message ?? 'failed seeding retry rows',
      );

      const ourEligibleIds = new Set(
        seeded
          .filter((r) => r.idempotency_key.startsWith('claim-elig-'))
          .map((r) => r.id),
      );
      const ourIneligibleIds = new Set(
        seeded
          .filter((r) => !r.idempotency_key.startsWith('claim-elig-'))
          .map((r) => r.id),
      );

      // Clamping: p_limit=0 should be clamped to 1
      const clampRes = await serviceClient.rpc('claim_retry_deliveries', {
        p_limit: 0,
      });
      assert(!clampRes.error, clampRes.error?.message);
      assert(
        Array.isArray(clampRes.data) && clampRes.data.length === 1,
        `expected p_limit=0 to clamp to 1 row, got ${clampRes.data?.length}`,
      );
      assert(
        clampRes.data[0].status === 'sending',
        `expected claimed row status='sending', got ${clampRes.data[0].status}`,
      );
      const firstId = clampRes.data[0].id;
      assert(
        ourEligibleIds.has(firstId),
        `expected first claimed id in eligible set, got ${firstId}`,
      );

      // Concurrent claims for remaining 2 eligible rows must be strictly disjoint
      const [cA, cB] = await Promise.all([
        serviceClient.rpc('claim_retry_deliveries', { p_limit: 2 }),
        serviceClient.rpc('claim_retry_deliveries', { p_limit: 2 }),
      ]);
      assert(!cA.error && !cB.error, cA.error?.message ?? cB.error?.message);
      const idsA = (cA.data ?? []).map((r) => r.id);
      const idsB = (cB.data ?? []).map((r) => r.id);
      const overlap = idsA.filter((id) => idsB.includes(id));
      assert(
        overlap.length === 0,
        `concurrent claim overlap detected: ${overlap.join(', ')}`,
      );
      const allClaimed = new Set([firstId, ...idsA, ...idsB]);
      assert(
        allClaimed.size === 3,
        `expected 3 total eligible rows claimed, got ${allClaimed.size}`,
      );
      for (const badId of ourIneligibleIds) {
        assert(
          !allClaimed.has(badId),
          `ineligible row ${badId} must not be claimed`,
        );
      }

      // No remaining eligible rows
      const emptyRes = await serviceClient.rpc('claim_retry_deliveries', {
        p_limit: 10,
      });
      assert(!emptyRes.error, emptyRes.error?.message);
      const leftover = (emptyRes.data ?? []).filter(
        (r) => ourEligibleIds.has(r.id) || ourIneligibleIds.has(r.id),
      );
      assert(
        leftover.length === 0,
        `expected 0 leftover claimed rows, got ${leftover.length}`,
      );
    },
  );

  await check(
    'service_role claim_retry_deliveries reclaims stale sending rows and skips fresh ones',
    async () => {
      const { error: clearErr } = await serviceClient
        .from('email_deliveries')
        .delete()
        .eq('lead_id', leadId);
      assert(
        !clearErr,
        clearErr?.message ?? 'failed clearing prior deliveries',
      );

      const staleUpdatedAt = new Date(Date.now() - 6 * 60_000).toISOString();
      const freshUpdatedAt = new Date().toISOString();

      const { data: seeded, error: seedErr } = await serviceClient
        .from('email_deliveries')
        .insert([
          {
            lead_id: leadId,
            idempotency_key: `claim-stale-sending-${runId}`,
            template: 'planner-link',
            status: 'sending',
            attempts: 1,
            max_attempts: 3,
            updated_at: staleUpdatedAt,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-fresh-sending-${runId}`,
            template: 'planner-link',
            status: 'sending',
            attempts: 1,
            max_attempts: 3,
            updated_at: freshUpdatedAt,
          },
          {
            lead_id: leadId,
            idempotency_key: `claim-stale-exhausted-${runId}`,
            template: 'planner-link',
            status: 'sending',
            attempts: 3,
            max_attempts: 3,
            updated_at: staleUpdatedAt,
          },
        ])
        .select('id, idempotency_key');
      assert(
        !seedErr && seeded,
        seedErr?.message ?? 'failed seeding sending lease rows',
      );

      const staleId = seeded.find((r) =>
        r.idempotency_key.startsWith('claim-stale-sending-'),
      )?.id;
      const freshId = seeded.find((r) =>
        r.idempotency_key.startsWith('claim-fresh-sending-'),
      )?.id;
      const exhaustedId = seeded.find((r) =>
        r.idempotency_key.startsWith('claim-stale-exhausted-'),
      )?.id;

      const claimRes = await serviceClient.rpc('claim_retry_deliveries', {
        p_limit: 10,
      });
      assert(!claimRes.error, claimRes.error?.message);
      const claimedIds = new Set((claimRes.data ?? []).map((r) => r.id));
      assert(
        claimedIds.has(staleId),
        'expected stale sending row to be reclaimed',
      );
      assert(
        !claimedIds.has(freshId),
        'expected fresh sending row to be skipped',
      );
      assert(
        !claimedIds.has(exhaustedId),
        'expected exhausted stale sending row to be skipped',
      );
      const reclaimedRow = claimRes.data.find((r) => r.id === staleId);
      assert(
        reclaimedRow?.attempts === 2 && reclaimedRow?.status === 'sending',
        `expected reclaimed attempts=2 status='sending', got ${JSON.stringify(reclaimedRow)}`,
      );
    },
  );

  // Positive + isolation check for admin_users aal2 self-read
  await check(
    'authenticated(aal2) admin sees only own admin_users row',
    async () => {
      const sel = await aal2Admin1Client
        .from('admin_users')
        .select('user_id, role');
      assert(!sel.error, sel.error?.message);
      assert(
        Array.isArray(sel.data) &&
          sel.data.length === 1 &&
          sel.data[0].user_id === u1.user.id &&
          sel.data[0].role === 'admin',
        `expected only admin 1 row, got ${JSON.stringify(sel.data)}`,
      );
    },
  );

  await check(
    'authenticated(aal2) non-admin sees 0 admin_users rows',
    async () => {
      const sel = await aal2NonAdminClient
        .from('admin_users')
        .select('user_id, role');
      assert(!sel.error, sel.error?.message);
      assert(
        Array.isArray(sel.data) && sel.data.length === 0,
        `expected 0 rows for non-admin aal2, got ${JSON.stringify(sel.data)}`,
      );
    },
  );

  await check(
    'authenticated(aal2) admin still blocked from other tables & RPC',
    async () => {
      for (const table of [
        'leads',
        'download_tokens',
        'email_deliveries',
        'webhook_events',
      ]) {
        const sel = await aal2Admin1Client.from(table).select('*');
        assertDenied(sel.error, `aal2 SELECT ${table}`);
      }
      const rpcRes = await aal2Admin1Client.rpc('consume_download_token', {
        p_token_hash: validTokenHash,
      });
      assertDenied(rpcRes.error, 'aal2 RPC consume_download_token');
      const claimRes = await aal2Admin1Client.rpc('claim_retry_deliveries', {
        p_limit: 5,
      });
      assertDenied(claimRes.error, 'aal2 RPC claim_retry_deliveries');
    },
  );

  // Checkpoint 1: planner_posts, post_likes, post_comments constraints, RLS, and RPCs
  let publishedPostId = '';
  let draftPostId = '';

  await check(
    'service_role planner_posts constraints reject traversal, >35MB, bad category/status',
    async () => {
      const validHash = sha256Hex(`pdf-${runId}`);
      const basePost = {
        slug: `rls-pub-${runId}`,
        title: 'RLS Published Test Planner',
        description: 'Temporary RLS test post',
        category: 'ramadan_planner',
        post_date: '2026-12-19',
        storage_driver: 'local',
        storage_key: `posts/2026/12/19/rls-pub-${runId}.pdf`,
        original_filename: 'rls-pub.pdf',
        file_size_bytes: 1024,
        page_count: 10,
        sha256_hex: validHash,
        status: 'published',
        uploaded_by: u1.user.id,
        published_at: new Date().toISOString(),
      };

      const { data: pub, error: pubErr } = await serviceClient
        .from('planner_posts')
        .insert(basePost)
        .select('id')
        .single();
      assert(
        !pubErr && pub,
        pubErr?.message ?? 'failed inserting published post',
      );
      publishedPostId = pub.id;
      createdPostIds.push(publishedPostId);

      const { data: drf, error: drfErr } = await serviceClient
        .from('planner_posts')
        .insert({
          ...basePost,
          slug: `rls-draft-${runId}`,
          storage_key: `posts/2026/12/19/rls-draft-${runId}.pdf`,
          status: 'draft',
          published_at: null,
        })
        .select('id')
        .single();
      assert(!drfErr && drf, drfErr?.message ?? 'failed inserting draft post');
      draftPostId = drf.id;
      createdPostIds.push(draftPostId);

      const badTraversal = await serviceClient.from('planner_posts').insert({
        ...basePost,
        slug: `rls-trav-${runId}`,
        storage_key: 'posts/2026/12/19/../secret.pdf',
      });
      assert(
        badTraversal.error && badTraversal.error.code === '23514',
        `expected 23514 on traversal storage_key, got ${badTraversal.error?.code}`,
      );

      const badSize = await serviceClient.from('planner_posts').insert({
        ...basePost,
        slug: `rls-size-${runId}`,
        storage_key: `posts/2026/12/19/rls-size-${runId}.pdf`,
        file_size_bytes: 36700161,
      });
      assert(
        badSize.error && badSize.error.code === '23514',
        `expected 23514 on >35MB file_size_bytes, got ${badSize.error?.code}`,
      );

      const badCat = await serviceClient.from('planner_posts').insert({
        ...basePost,
        slug: `rls-cat-${runId}`,
        storage_key: `posts/2026/12/19/rls-cat-${runId}.pdf`,
        category: 'paid_course',
      });
      assert(
        badCat.error && badCat.error.code === '23514',
        `expected 23514 on invalid category, got ${badCat.error?.code}`,
      );

      const badStatus = await serviceClient.from('planner_posts').insert({
        ...basePost,
        slug: `rls-stat-${runId}`,
        storage_key: `posts/2026/12/19/rls-stat-${runId}.pdf`,
        status: 'deleted',
      });
      assert(
        badStatus.error && badStatus.error.code === '23514',
        `expected 23514 on invalid status, got ${badStatus.error?.code}`,
      );
    },
  );

  for (const [roleName, client] of [
    ['anon', anonClient],
    ['authenticated(aal1)', aal1Client],
    ['authenticated(aal2)', aal2Admin1Client],
  ]) {
    await check(
      `${roleName} blocked from planner_posts, post_likes, post_comments and RPCs`,
      async () => {
        const visitorHash = sha256Hex(`blocked-visitor-${runId}`);
        for (const tbl of ['planner_posts', 'post_likes', 'post_comments']) {
          const sel = await client.from(tbl).select('*');
          assertDenied(sel.error, `${roleName} SELECT ${tbl}`);
        }
        const insPost = await client.from('planner_posts').insert({
          slug: `blocked-${randomUUID().slice(0, 8)}`,
          title: 'Blocked',
          category: 'guide',
          post_date: '2026-12-19',
          storage_driver: 'local',
          storage_key: `posts/2026/12/19/blocked-${randomUUID().slice(0, 8)}.pdf`,
          original_filename: 'blocked.pdf',
          file_size_bytes: 100,
          sha256_hex: visitorHash,
        });
        assertDenied(insPost.error, `${roleName} INSERT planner_posts`);

        const likeRpc = await client.rpc('toggle_post_like', {
          p_post_id: publishedPostId,
          p_visitor_hash: visitorHash,
        });
        assertDenied(likeRpc.error, `${roleName} RPC toggle_post_like`);

        const modRpc = await client.rpc('moderate_post_comment', {
          p_comment_id: randomUUID(),
          p_new_status: 'approved',
          p_admin_id: u1.user.id,
        });
        assertDenied(modRpc.error, `${roleName} RPC moderate_post_comment`);
      },
    );
  }

  await check(
    'service_role toggle_post_like blocks draft posts and stays accurate under concurrency',
    async () => {
      const v1 = sha256Hex(`visitor-1-${runId}`);
      const v2 = sha256Hex(`visitor-2-${runId}`);

      const draftLike = await serviceClient.rpc('toggle_post_like', {
        p_post_id: draftPostId,
        p_visitor_hash: v1,
      });
      assert(!draftLike.error, draftLike.error?.message);
      assert(
        Array.isArray(draftLike.data) && draftLike.data.length === 0,
        'draft post toggle_post_like must return 0 rows',
      );

      // Two distinct visitors liking concurrently must yield likes_count = 2
      const [l1, l2] = await Promise.all([
        serviceClient.rpc('toggle_post_like', {
          p_post_id: publishedPostId,
          p_visitor_hash: v1,
        }),
        serviceClient.rpc('toggle_post_like', {
          p_post_id: publishedPostId,
          p_visitor_hash: v2,
        }),
      ]);
      assert(!l1.error && !l2.error, l1.error?.message ?? l2.error?.message);

      const { data: postAfter2 } = await serviceClient
        .from('planner_posts')
        .select('likes_count')
        .eq('id', publishedPostId)
        .single();
      assert(
        postAfter2?.likes_count === 2,
        `expected likes_count=2 after 2 concurrent likes, got ${postAfter2?.likes_count}`,
      );

      // Concurrent double-toggle from same visitor must keep likes_count consistent with post_likes rows
      await Promise.all([
        serviceClient.rpc('toggle_post_like', {
          p_post_id: publishedPostId,
          p_visitor_hash: v1,
        }),
        serviceClient.rpc('toggle_post_like', {
          p_post_id: publishedPostId,
          p_visitor_hash: v1,
        }),
      ]);
      const { count: realCount } = await serviceClient
        .from('post_likes')
        .select('*', { count: 'exact', head: true })
        .eq('post_id', publishedPostId);
      const { data: postAfterRace } = await serviceClient
        .from('planner_posts')
        .select('likes_count')
        .eq('id', publishedPostId)
        .single();
      assert(
        postAfterRace?.likes_count === realCount,
        `likes_count (${postAfterRace?.likes_count}) drifted from post_likes count (${realCount})`,
      );
    },
  );

  await check(
    'service_role moderate_post_comment tracks approved-only comments_count accurately',
    async () => {
      const vHash = sha256Hex(`commenter-${runId}`);
      const { data: inserted, error: insErr } = await serviceClient
        .from('post_comments')
        .insert([
          {
            post_id: publishedPostId,
            display_name: 'Reader One',
            body: 'JazakAllah khair for this free planner.',
            visitor_hash: vHash,
            status: 'pending',
          },
          {
            post_id: publishedPostId,
            display_name: 'Reader Two',
            body: 'Very helpful Ramadan checklist.',
            visitor_hash: vHash,
            status: 'pending',
          },
        ])
        .select('id');
      assert(
        !insErr && inserted?.length === 2,
        insErr?.message ?? 'insert failed',
      );

      const [c1, c2] = inserted;

      // Pending excluded
      const before = await serviceClient
        .from('planner_posts')
        .select('comments_count')
        .eq('id', publishedPostId)
        .single();
      assert(
        before.data?.comments_count === 0,
        'pending comments must not count',
      );

      // Invalid status rejected
      const badMod = await serviceClient.rpc('moderate_post_comment', {
        p_comment_id: c1.id,
        p_new_status: 'pending',
        p_admin_id: u1.user.id,
      });
      assert(
        badMod.error && badMod.error.code === '22023',
        `expected 22023 for invalid status, got ${badMod.error?.code}`,
      );

      // Approve c1 -> 1, approve c2 -> 2, reject c1 -> 1, hide c2 -> 0
      const a1 = await serviceClient.rpc('moderate_post_comment', {
        p_comment_id: c1.id,
        p_new_status: 'approved',
        p_admin_id: u1.user.id,
      });
      assert(
        !a1.error && a1.data?.[0]?.status === 'approved',
        a1.error?.message,
      );

      const a2 = await serviceClient.rpc('moderate_post_comment', {
        p_comment_id: c2.id,
        p_new_status: 'approved',
        p_admin_id: u1.user.id,
      });
      assert(!a2.error, a2.error?.message);

      let postCheck = await serviceClient
        .from('planner_posts')
        .select('comments_count')
        .eq('id', publishedPostId)
        .single();
      assert(
        postCheck.data?.comments_count === 2,
        `expected 2 approved comments, got ${postCheck.data?.comments_count}`,
      );

      await serviceClient.rpc('moderate_post_comment', {
        p_comment_id: c1.id,
        p_new_status: 'rejected',
        p_admin_id: u1.user.id,
      });
      postCheck = await serviceClient
        .from('planner_posts')
        .select('comments_count')
        .eq('id', publishedPostId)
        .single();
      assert(
        postCheck.data?.comments_count === 1,
        `expected 1 approved comment after reject, got ${postCheck.data?.comments_count}`,
      );

      await serviceClient.rpc('moderate_post_comment', {
        p_comment_id: c2.id,
        p_new_status: 'hidden',
        p_admin_id: u1.user.id,
      });
      postCheck = await serviceClient
        .from('planner_posts')
        .select('comments_count')
        .eq('id', publishedPostId)
        .single();
      assert(
        postCheck.data?.comments_count === 0,
        `expected 0 approved comments after hide, got ${postCheck.data?.comments_count}`,
      );
    },
  );

  // Checkpoint 5B.1: feedback_messages constraints & deny-by-default RLS
  await check(
    'service_role feedback_messages accepts valid rows and enforces constraints',
    async () => {
      const vHash = sha256Hex(`feedback-${runId}`);
      const { data: anonMsg, error: anonMsgErr } = await serviceClient
        .from('feedback_messages')
        .insert({
          name: 'Anonymous Reader',
          email: null,
          topic: 'dua_request',
          message: 'Please keep our family in your duas.',
          visitor_hash: vHash,
        })
        .select('id, status')
        .single();
      assert(
        !anonMsgErr && anonMsg && anonMsg.status === 'new',
        anonMsgErr?.message ?? 'failed anonymous feedback insert',
      );
      createdFeedbackIds.push(anonMsg.id);

      const { data: emailMsg, error: emailMsgErr } = await serviceClient
        .from('feedback_messages')
        .insert({
          name: 'Reader With Email',
          email: `fb-${runId}@example.test`,
          topic: 'content_correction',
          message: 'Small typo noted on page 3 of the planner.',
          visitor_hash: vHash,
        })
        .select('id')
        .single();
      assert(
        !emailMsgErr && emailMsg,
        emailMsgErr?.message ?? 'failed email feedback insert',
      );
      createdFeedbackIds.push(emailMsg.id);

      const badEmail = await serviceClient.from('feedback_messages').insert({
        name: 'Bad Email',
        email: `UPPER-${runId}@Example.Test`,
        topic: 'feedback',
        message: 'Testing uppercase email rejection.',
        visitor_hash: vHash,
      });
      assert(
        badEmail.error && badEmail.error.code === '23514',
        `expected 23514 on non-normalized email, got ${badEmail.error?.code}`,
      );

      const badTopic = await serviceClient.from('feedback_messages').insert({
        name: 'Bad Topic',
        topic: 'refund',
        message: 'Testing invalid topic rejection.',
        visitor_hash: vHash,
      });
      assert(
        badTopic.error && badTopic.error.code === '23514',
        `expected 23514 on invalid topic, got ${badTopic.error?.code}`,
      );

      const badStatus = await serviceClient.from('feedback_messages').insert({
        name: 'Bad Status',
        topic: 'bug',
        message: 'Testing invalid status rejection.',
        status: 'published',
        visitor_hash: vHash,
      });
      assert(
        badStatus.error && badStatus.error.code === '23514',
        `expected 23514 on invalid status, got ${badStatus.error?.code}`,
      );

      const tooShort = await serviceClient.from('feedback_messages').insert({
        name: 'Short',
        topic: 'other',
        message: 'hi',
        visitor_hash: vHash,
      });
      assert(
        tooShort.error && tooShort.error.code === '23514',
        `expected 23514 on short message, got ${tooShort.error?.code}`,
      );
    },
  );

  for (const [roleName, client] of [
    ['anon', anonClient],
    ['authenticated(aal1)', aal1Client],
    ['authenticated(aal2)', aal2Admin1Client],
  ]) {
    await check(
      `${roleName} blocked from feedback_messages (SELECT/INSERT/UPDATE/DELETE)`,
      async () => {
        const sel = await client.from('feedback_messages').select('*');
        assertDenied(sel.error, `${roleName} SELECT feedback_messages`);

        const ins = await client.from('feedback_messages').insert({
          name: 'Blocked',
          topic: 'feedback',
          message: 'Should be blocked by RLS.',
          visitor_hash: sha256Hex(`blocked-fb-${runId}`),
        });
        assertDenied(ins.error, `${roleName} INSERT feedback_messages`);

        const upd = await client
          .from('feedback_messages')
          .update({ status: 'read' })
          .eq('id', randomUUID());
        assertDenied(upd.error, `${roleName} UPDATE feedback_messages`);

        const del = await client
          .from('feedback_messages')
          .delete()
          .eq('id', randomUUID());
        assertDenied(del.error, `${roleName} DELETE feedback_messages`);
      },
    );
  }
}

try {
  await main();
} finally {
  // Explicitly clean up every table in FK-safe child-first order
  for (const wk of createdWebhookKeys) {
    await serviceClient
      .from('webhook_events')
      .delete()
      .eq('provider', wk.provider)
      .eq('event_id', wk.event_id);
  }
  for (const id of createdLeadIds) {
    await serviceClient.from('email_deliveries').delete().eq('lead_id', id);
    await serviceClient.from('download_tokens').delete().eq('lead_id', id);
  }
  for (const id of createdFeedbackIds) {
    await serviceClient.from('feedback_messages').delete().eq('id', id);
  }
  for (const id of createdPostIds) {
    await serviceClient.from('post_comments').delete().eq('post_id', id);
    await serviceClient.from('post_likes').delete().eq('post_id', id);
    await serviceClient.from('planner_posts').delete().eq('id', id);
  }
  for (const id of createdUserIds) {
    await serviceClient.from('admin_users').delete().eq('user_id', id);
  }
  for (const id of createdLeadIds) {
    await serviceClient.from('leads').delete().eq('id', id);
  }
  for (const id of createdUserIds) {
    await serviceClient.auth.admin.deleteUser(id);
  }
}

console.log(`\nRLS test summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
