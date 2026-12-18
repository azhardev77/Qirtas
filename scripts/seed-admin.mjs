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

loadDotEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.SEED_ADMIN_PASSWORD;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
  );
  process.exit(1);
}

let parsedUrl;
try {
  parsedUrl = new URL(supabaseUrl);
} catch {
  console.error(`Invalid NEXT_PUBLIC_SUPABASE_URL: ${supabaseUrl}`);
  process.exit(1);
}

const ALLOWED_LOCAL_HOSTNAMES = new Set([
  '127.0.0.1',
  'localhost',
  '[::1]',
  '::1',
]);
if (
  (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') ||
  !ALLOWED_LOCAL_HOSTNAMES.has(parsedUrl.hostname)
) {
  console.error(
    `Refusing to seed admin against non-local host: ${parsedUrl.hostname}`,
  );
  process.exit(1);
}

if (!adminEmail || !adminPassword || adminPassword.length < 10) {
  console.error(
    'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (>= 10 chars) in env or .env.local before running scripts/seed-admin.mjs.',
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

async function main() {
  const { data: listData, error: listErr } =
    await supabase.auth.admin.listUsers({ perPage: 200 });
  if (listErr) throw listErr;

  let user = listData.users.find((u) => u.email?.toLowerCase() === adminEmail);

  if (!user) {
    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
      });
    if (createErr || !created.user) {
      throw createErr ?? new Error('Failed to create admin user.');
    }
    user = created.user;
    console.log(`Created local auth admin user: ${adminEmail} (${user.id})`);
  } else {
    const { data: updated, error: updErr } =
      await supabase.auth.admin.updateUserById(user.id, {
        password: adminPassword,
        email_confirm: true,
      });
    if (updErr || !updated.user) {
      throw updErr ?? new Error('Failed to update existing admin user.');
    }
    user = updated.user;
    console.log(`Updated local auth admin user: ${adminEmail} (${user.id})`);
  }

  const { error: upsertErr } = await supabase
    .from('admin_users')
    .upsert({ user_id: user.id, role: 'admin' }, { onConflict: 'user_id' });
  if (upsertErr) throw upsertErr;

  console.log('Ensured public.admin_users entry with role="admin".');
  console.log('\nNext step — enroll TOTP MFA (required for aal2 access):');
  console.log('  1. Start the app (`pnpm dev` or `pnpm start`).');
  console.log(
    '  2. Visit /admin/login and sign in with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.',
  );
  console.log(
    '  3. Scan the TOTP QR code (or copy the secret) into your authenticator app.',
  );
  console.log(
    '  4. Enter the 6-digit code to upgrade your session to aal2 and unlock /admin.',
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
