const REQUIRED_PRODUCTION_ENV_VARS = [
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'NEXT_PUBLIC_META_PIXEL_ID',
  'SUPABASE_SERVICE_ROLE_KEY',
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
  'RESEND_WEBHOOK_SECRET',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'TURNSTILE_SECRET_KEY',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'META_CAPI_ACCESS_TOKEN',
  'LEAD_SESSION_SECRET',
  'CRON_SECRET',
] as const;

const missing = REQUIRED_PRODUCTION_ENV_VARS.filter((name) => {
  const value = process.env[name];
  return value === undefined || value.trim() === '';
});

if (missing.length > 0) {
  console.error(
    `Missing required production environment variables (${missing.length}):`,
  );
  for (const name of missing) {
    console.error(`  - ${name}`);
  }
  process.exit(1);
}

console.log(
  `All ${REQUIRED_PRODUCTION_ENV_VARS.length} production environment variables are set.`,
);
