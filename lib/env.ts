import 'server-only';
import { z } from 'zod';

const optionalNonEmpty = z.string().min(1).optional();
const optionalUrl = z.url().optional();

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optionalNonEmpty,
  NEXT_PUBLIC_META_PIXEL_ID: optionalNonEmpty,
});

export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  RESEND_API_KEY: optionalNonEmpty,
  RESEND_FROM_EMAIL: optionalNonEmpty,
  RESEND_WEBHOOK_SECRET: optionalNonEmpty,
  R2_ACCOUNT_ID: optionalNonEmpty,
  R2_ACCESS_KEY_ID: optionalNonEmpty,
  R2_SECRET_ACCESS_KEY: optionalNonEmpty,
  R2_BUCKET_NAME: optionalNonEmpty,
  TURNSTILE_SECRET_KEY: optionalNonEmpty,
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalNonEmpty,
  META_CAPI_ACCESS_TOKEN: optionalNonEmpty,
  LEAD_SESSION_SECRET: optionalNonEmpty,
  CRON_SECRET: optionalNonEmpty,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type EnvKey = keyof PublicEnv | keyof ServerEnv;

type RawEnv = Record<string, string | undefined>;

function normalizeEmptyEnv(raw: RawEnv, keys: readonly string[]): RawEnv {
  const normalized: RawEnv = {};
  for (const key of keys) {
    const value = raw[key];
    normalized[key] = value === '' ? undefined : value;
  }
  return normalized;
}

export function parsePublicEnv(raw: RawEnv = process.env): PublicEnv {
  const input = normalizeEmptyEnv(raw, Object.keys(publicEnvSchema.shape));
  const result = publicEnvSchema.safeParse(input);
  if (!result.success) {
    throw new Error(
      `Invalid public environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export function parseServerEnv(raw: RawEnv = process.env): ServerEnv {
  const input = normalizeEmptyEnv(raw, Object.keys(serverEnvSchema.shape));
  const result = serverEnvSchema.safeParse(input);
  if (!result.success) {
    throw new Error(
      `Invalid server environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export const publicEnv: PublicEnv = parsePublicEnv(process.env);
export const serverEnv: ServerEnv = parseServerEnv(process.env);

export function requireEnv<K extends EnvKey>(
  key: K,
): NonNullable<(PublicEnv & ServerEnv)[K]> {
  const value = Object.prototype.hasOwnProperty.call(publicEnvSchema.shape, key)
    ? publicEnv[key as keyof PublicEnv]
    : serverEnv[key as keyof ServerEnv];

  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value as NonNullable<(PublicEnv & ServerEnv)[K]>;
}
