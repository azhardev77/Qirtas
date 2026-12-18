import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const REPO_ROOT = process.cwd();
const GENERATED_DIR = resolve(REPO_ROOT, '.local-storage/generated');
const LOCAL_STORAGE_ROOT = resolve(
  REPO_ROOT,
  process.env.LOCAL_STORAGE_DIR || '.local-storage',
);

function loadDotEnvLocal() {
  const envPath = resolve(REPO_ROOT, '.env.local');
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function getTodayIST(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

loadDotEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
  );
  process.exit(1);
}

const hostname = new URL(supabaseUrl).hostname;
if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostname)) {
  console.error(`Refusing to seed posts against non-local host: ${hostname}`);
  process.exit(1);
}

const manifestPath = join(GENERATED_DIR, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error(
    'Missing .local-storage/generated/manifest.json. Run `node scripts/generate-pdfs.mjs` first.',
  );
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function safeRemoveLocalKey(key) {
  if (!key) return;
  const full = resolve(LOCAL_STORAGE_ROOT, key);
  if (full.startsWith(LOCAL_STORAGE_ROOT) && existsSync(full)) {
    rmSync(full, { force: true });
  }
}

async function main() {
  const postDate = getTodayIST();
  const [y, m, d] = postDate.split('-');
  const targetDir = resolve(LOCAL_STORAGE_ROOT, 'posts', y, m, d);
  mkdirSync(targetDir, { recursive: true });

  for (const item of manifest) {
    const srcPdf = join(GENERATED_DIR, item.filename);
    const srcCover = join(GENERATED_DIR, item.coverFilename);
    if (!existsSync(srcPdf) || !existsSync(srcCover)) {
      throw new Error(`Missing generated asset for ${item.slug}`);
    }

    const { data: existing } = await supabase
      .from('planner_posts')
      .select('id, storage_key, cover_storage_key')
      .eq('slug', item.slug)
      .maybeSingle();

    if (existing?.storage_key) safeRemoveLocalKey(existing.storage_key);
    if (existing?.cover_storage_key) {
      safeRemoveLocalKey(existing.cover_storage_key);
    }

    const fileId = randomUUID();
    const storageKey = `posts/${y}/${m}/${d}/${fileId}.pdf`;
    const coverStorageKey = `posts/${y}/${m}/${d}/${fileId}-cover.png`;

    copyFileSync(srcPdf, resolve(LOCAL_STORAGE_ROOT, storageKey));
    copyFileSync(srcCover, resolve(LOCAL_STORAGE_ROOT, coverStorageKey));

    const payload = {
      slug: item.slug,
      title: item.title,
      description: item.description,
      category: item.category,
      post_date: postDate,
      storage_driver: 'local',
      storage_key: storageKey,
      cover_storage_key: coverStorageKey,
      original_filename: item.filename,
      file_size_bytes: item.bytes,
      page_count: item.pageCount,
      sha256_hex: item.sha256Hex,
      author_credit: '@Propheticechoes',
      status: 'published',
      published_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('planner_posts')
      .upsert(payload, { onConflict: 'slug' });
    if (error) {
      safeRemoveLocalKey(storageKey);
      safeRemoveLocalKey(coverStorageKey);
      throw error;
    }

    console.log(
      `SEEDED ${item.slug} (${postDate}) -> ${storageKey} [${item.pageCount} pages, ${item.bytes} bytes]`,
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
