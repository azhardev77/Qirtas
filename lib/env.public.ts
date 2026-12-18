export const PUBLIC_ENV_KEYS = [
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'NEXT_PUBLIC_META_PIXEL_ID',
] as const;

export type PublicEnvKey = (typeof PUBLIC_ENV_KEYS)[number];

export type PublicEnv = {
  NEXT_PUBLIC_SITE_URL: string;
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  NEXT_PUBLIC_TURNSTILE_SITE_KEY?: string;
  NEXT_PUBLIC_META_PIXEL_ID?: string;
};

type RawPublicEnv = Record<string, string | undefined>;

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === '' ? undefined : value;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function readStaticPublicEnv(): RawPublicEnv {
  return {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID,
  };
}

export function parsePublicEnv(
  raw: RawPublicEnv = readStaticPublicEnv(),
): PublicEnv {
  const siteUrl = emptyToUndefined(raw.NEXT_PUBLIC_SITE_URL);
  const supabaseUrl = emptyToUndefined(raw.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseAnonKey = emptyToUndefined(raw.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const turnstileSiteKey = emptyToUndefined(raw.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const metaPixelId = emptyToUndefined(raw.NEXT_PUBLIC_META_PIXEL_ID);

  const errors: string[] = [];

  if (!siteUrl || !isValidHttpUrl(siteUrl)) {
    errors.push('NEXT_PUBLIC_SITE_URL must be a valid http(s) URL');
  }
  if (!supabaseUrl || !isValidHttpUrl(supabaseUrl)) {
    errors.push('NEXT_PUBLIC_SUPABASE_URL must be a valid http(s) URL');
  }
  if (!supabaseAnonKey || supabaseAnonKey.length < 1) {
    errors.push('NEXT_PUBLIC_SUPABASE_ANON_KEY must be a non-empty string');
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid public environment variables:\n${errors.join('\n')}`,
    );
  }

  return {
    NEXT_PUBLIC_SITE_URL: siteUrl!,
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl!,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseAnonKey!,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: turnstileSiteKey,
    NEXT_PUBLIC_META_PIXEL_ID: metaPixelId,
  };
}

export const publicEnv: PublicEnv = parsePublicEnv();
