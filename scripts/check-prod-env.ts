const REQUIRED_PRODUCTION_ENV_VARS = [
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'NEXT_PUBLIC_META_PIXEL_ID',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ALLOW_LOCAL_DRIVERS',
  'STORAGE_DRIVER',
  'LOCAL_STORAGE_DIR',
  'EMAIL_DRIVER',
  'RATE_LIMIT_DRIVER',
  'TURNSTILE_MODE',
  'META_TRACKING_MODE',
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

const OPTIONAL_IN_PROD_VARS = new Set<string>([
  'ALLOW_LOCAL_DRIVERS',
  'LOCAL_STORAGE_DIR',
]);

const errors: string[] = [];

if (process.env.ALLOW_LOCAL_DRIVERS === 'true') {
  errors.push('ALLOW_LOCAL_DRIVERS must NOT be "true" in production.');
}

const requiredDriverValues: Record<string, string> = {
  STORAGE_DRIVER: 'r2',
  EMAIL_DRIVER: 'resend',
  RATE_LIMIT_DRIVER: 'upstash',
  TURNSTILE_MODE: 'verify',
};

for (const [name, expected] of Object.entries(requiredDriverValues)) {
  const actual = process.env[name];
  if (actual !== expected) {
    errors.push(
      `${name} must be "${expected}" in production (got "${actual ?? ''}").`,
    );
  }
}

const missing = REQUIRED_PRODUCTION_ENV_VARS.filter((name) => {
  if (OPTIONAL_IN_PROD_VARS.has(name)) return false;
  const value = process.env[name];
  return value === undefined || value.trim() === '';
});

if (missing.length > 0) {
  errors.push(
    `Missing required production environment variables (${missing.length}): ${missing.join(', ')}`,
  );
}

if (errors.length > 0) {
  console.error('Production environment check failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `Production environment check passed (${REQUIRED_PRODUCTION_ENV_VARS.length} keys validated).`,
);
