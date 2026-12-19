const REQUIRED_PRODUCTION_ENV_VARS = [
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'NEXT_PUBLIC_META_PIXEL_ID',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ALLOW_LOCAL_DRIVERS',
  'STORAGE_DRIVER',
  'SUPABASE_STORAGE_BUCKET',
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

const freeLaunch = process.argv.includes('--free-launch');
const errors: string[] = [];
const notes: string[] = [];

if (process.env.ALLOW_LOCAL_DRIVERS === 'true') {
  errors.push('ALLOW_LOCAL_DRIVERS must NOT be "true" in production.');
}

if (freeLaunch) {
  const storageDriver = process.env.STORAGE_DRIVER;
  if (storageDriver !== 'supabase' && storageDriver !== 'r2') {
    errors.push(
      `STORAGE_DRIVER must be "supabase" or "r2" for free launch (got "${storageDriver ?? ''}").`,
    );
  }

  const emailDriver = process.env.EMAIL_DRIVER;
  if (emailDriver !== 'off' && emailDriver !== 'resend') {
    errors.push(
      `EMAIL_DRIVER must be "off" or "resend" for free launch (got "${emailDriver ?? ''}").`,
    );
  }

  const coreRequired = [
    'NEXT_PUBLIC_SITE_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'LEAD_SESSION_SECRET',
    'CRON_SECRET',
  ];
  if (storageDriver === 'r2') {
    coreRequired.push(
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET_NAME',
    );
  }
  if (emailDriver === 'resend') {
    coreRequired.push(
      'RESEND_API_KEY',
      'RESEND_FROM_EMAIL',
      'RESEND_WEBHOOK_SECRET',
    );
  }

  const rateLimitDriver = process.env.RATE_LIMIT_DRIVER;
  if (rateLimitDriver === 'memory') {
    errors.push('RATE_LIMIT_DRIVER must NOT be "memory" in production.');
  } else if (rateLimitDriver === 'upstash') {
    coreRequired.push('UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN');
  } else {
    notes.push(
      'WARNING: RATE_LIMIT_DRIVER is unset — likes, comments, and feedback will fail closed (503) in production until RATE_LIMIT_DRIVER=upstash + UPSTASH_REDIS_REST_* are configured.',
    );
  }

  const turnstileMode = process.env.TURNSTILE_MODE;
  if (turnstileMode === 'bypass') {
    errors.push('TURNSTILE_MODE must NOT be "bypass" in production.');
  } else if (turnstileMode === 'verify') {
    coreRequired.push('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY');
  } else {
    notes.push(
      'WARNING: TURNSTILE_MODE is unset — comments and feedback will fail closed (503) in production until TURNSTILE_MODE=verify + Turnstile keys are configured.',
    );
  }

  if (
    storageDriver === 'supabase' &&
    (!process.env.SUPABASE_STORAGE_BUCKET ||
      process.env.SUPABASE_STORAGE_BUCKET.trim() === '')
  ) {
    notes.push(
      'SUPABASE_STORAGE_BUCKET is unset — defaults to "qirtas-posts".',
    );
  }

  const missing = coreRequired.filter((name) => {
    const value = process.env[name];
    return value === undefined || value.trim() === '';
  });

  if (missing.length > 0) {
    errors.push(
      `Missing required free-launch environment variables (${missing.length}): ${missing.join(', ')}`,
    );
  }
} else {
  const OPTIONAL_IN_PROD_VARS = new Set<string>([
    'ALLOW_LOCAL_DRIVERS',
    'LOCAL_STORAGE_DIR',
    'SUPABASE_STORAGE_BUCKET',
  ]);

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
}

if (errors.length > 0) {
  console.error('Production environment check failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  freeLaunch
    ? `Free-launch environment check passed (STORAGE_DRIVER=${process.env.STORAGE_DRIVER}, EMAIL_DRIVER=${process.env.EMAIL_DRIVER}).`
    : `Production environment check passed (${REQUIRED_PRODUCTION_ENV_VARS.length} keys validated).`,
);
for (const note of notes) {
  console.log(`  note: ${note}`);
}
