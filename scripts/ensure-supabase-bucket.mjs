#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_BUCKET = 'qirtas-posts';
const FILE_SIZE_LIMIT_BYTES = 36_700_160; // 35 MB
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
  'text/csv',
];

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

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET;

  if (!url || !serviceKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existing, error: getErr } =
    await supabase.storage.getBucket(bucket);

  if (existing && !getErr) {
    const { error: updateErr } = await supabase.storage.updateBucket(bucket, {
      public: false,
      fileSizeLimit: FILE_SIZE_LIMIT_BYTES,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
    });
    if (updateErr) {
      console.error(
        `Failed to update bucket "${bucket}": ${updateErr.message}`,
      );
      process.exit(1);
    }
    console.log(`Updated existing private bucket "${bucket}".`);
    return;
  }

  const { error: createErr } = await supabase.storage.createBucket(bucket, {
    public: false,
    fileSizeLimit: FILE_SIZE_LIMIT_BYTES,
    allowedMimeTypes: ALLOWED_MIME_TYPES,
  });

  if (createErr) {
    console.error(`Failed to create bucket "${bucket}": ${createErr.message}`);
    process.exit(1);
  }

  console.log(`Created private bucket "${bucket}" (35 MB limit, safe MIMEs).`);
}

main();
