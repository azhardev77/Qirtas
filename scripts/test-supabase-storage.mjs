#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const BUCKET = 'qirtas-posts';

function loadEnvLocal() {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (process.env[key] !== undefined) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function assert(cond, msg) {
  if (!cond) {
    console.error(`FAIL  ${msg}`);
    process.exitCode = 1;
    throw new Error(msg);
  }
  console.log(`PASS  ${msg}`);
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      'Missing local NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
    );
  }

  const hostname = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(
      `Refusing storage integration test against non-local host: ${hostname}`,
    );
  }

  // 1. Run ensure-supabase-bucket.mjs idempotently
  const ensureRes = spawnSync(
    process.execPath,
    [resolve(process.cwd(), 'scripts/ensure-supabase-bucket.mjs')],
    {
      encoding: 'utf8',
      env: { ...process.env, SUPABASE_STORAGE_BUCKET: BUCKET },
    },
  );
  assert(ensureRes.status === 0, 'ensure-supabase-bucket.mjs ran idempotently');

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const runTag = randomBytes(4).toString('hex');
  const testPrefix = `posts/2099/01/01/test-${runTag}`;
  const uploadedKeys = [];

  const generatedPdfPath = resolve(
    process.cwd(),
    '.local-storage/generated/Qirtas_Ramadan_Planner_2026-2027.pdf',
  );
  const pdfBytes = existsSync(generatedPdfPath)
    ? readFileSync(generatedPdfPath)
    : Buffer.from('%PDF-1.4\n' + '0'.repeat(2048) + '\n%%EOF\n', 'ascii');
  const txtBytes = Buffer.from(
    'Assalamu Alaikum\nLiteral check: <script>not executed</script>\n',
    'utf8',
  );
  const csvBytes = Buffer.from(
    'Day,Focus,Note\n1,Suhoor,"Drink water, stay calm"\n',
    'utf8',
  );

  const fixtures = [
    {
      key: `${testPrefix}-planner.pdf`,
      bytes: pdfBytes,
      contentType: 'application/pdf',
      downloadName: 'Qirtas_Ramadan_Planner_2026-2027.pdf',
      checkRange: true,
    },
    {
      key: `${testPrefix}-note.txt`,
      bytes: txtBytes,
      contentType: 'text/plain',
      downloadName: 'note.txt',
      checkRange: false,
    },
    {
      key: `${testPrefix}-table.csv`,
      bytes: csvBytes,
      contentType: 'text/csv',
      downloadName: 'table.csv',
      checkRange: false,
    },
  ];

  try {
    for (const fx of fixtures) {
      // 2. Signed upload URL -> uploadToSignedUrl
      const { data: target, error: targetErr } = await supabase.storage
        .from(BUCKET)
        .createSignedUploadUrl(fx.key, { upsert: false });
      assert(
        !targetErr && Boolean(target?.token),
        `createSignedUploadUrl(${fx.key})`,
      );

      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .uploadToSignedUrl(target.path, target.token, fx.bytes, {
          contentType: fx.contentType,
        });
      assert(!upErr, `uploadToSignedUrl(${fx.key})`);
      uploadedKeys.push(target.path);

      // 3. Inline signed URL: full GET (200) and Range GET (206 for pdfjs-dist)
      const { data: inlineSigned, error: inlineErr } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(fx.key, 120);
      assert(
        !inlineErr && Boolean(inlineSigned?.signedUrl),
        `createSignedUrl inline (${fx.key})`,
      );

      const fullRes = await fetch(inlineSigned.signedUrl, {
        cache: 'no-store',
      });
      assert(
        fullRes.status === 200,
        `signed GET returned HTTP 200 (${fx.key})`,
      );
      const streamedBuf = Buffer.from(await fullRes.arrayBuffer());
      assert(
        sha256(streamedBuf) === sha256(fx.bytes),
        `signed GET SHA-256 matches uploaded bytes (${fx.key})`,
      );

      if (fx.checkRange) {
        const rangeRes = await fetch(inlineSigned.signedUrl, {
          headers: { Range: 'bytes=0-1023' },
          cache: 'no-store',
        });
        assert(
          rangeRes.status === 206,
          `Range GET bytes=0-1023 returned HTTP 206 (${fx.key})`,
        );
        const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
        assert(
          rangeBuf.byteLength === 1024 &&
            rangeBuf.subarray(0, 5).toString('ascii') === '%PDF-',
          `Range GET returned 1024 bytes starting with %PDF- (${fx.key})`,
        );
      }

      // 4. Attachment signed URL: Content-Disposition: attachment
      const { data: dlSigned, error: dlErr } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(fx.key, 120, { download: fx.downloadName });
      assert(
        !dlErr && Boolean(dlSigned?.signedUrl),
        `createSignedUrl attachment (${fx.key})`,
      );

      const attRes = await fetch(dlSigned.signedUrl, { cache: 'no-store' });
      const disp = attRes.headers.get('content-disposition') ?? '';
      assert(
        attRes.status === 200 && disp.toLowerCase().includes('attachment'),
        `attachment signed URL returns Content-Disposition: attachment (${fx.key})`,
      );
      await attRes.body?.cancel().catch(() => {});

      // 5. SDK download() exact SHA-256 match
      const { data: blob, error: getErr } = await supabase.storage
        .from(BUCKET)
        .download(fx.key);
      assert(!getErr && blob !== null, `SDK download(${fx.key})`);
      const dlBuf = Buffer.from(await blob.arrayBuffer());
      assert(
        sha256(dlBuf) === sha256(fx.bytes),
        `SDK download SHA-256 match (${fx.key})`,
      );
    }
  } finally {
    if (uploadedKeys.length > 0) {
      const { error: rmErr } = await supabase.storage
        .from(BUCKET)
        .remove(uploadedKeys);
      assert(!rmErr, `cleanup removed ${uploadedKeys.length} test object(s)`);
    }
    const { data: leftover, error: listErr } = await supabase.storage
      .from(BUCKET)
      .list('posts/2099/01/01', { search: `test-${runTag}` });
    assert(
      !listErr && (leftover?.length ?? 0) === 0,
      'bucket test prefix verified clean (0 leftover objects)',
    );
  }

  console.log('\nSupabase Storage integration test passed.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
