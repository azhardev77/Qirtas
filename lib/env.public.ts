import { z } from 'zod';

const optionalNonEmpty = z.string().min(1).optional();

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optionalNonEmpty,
  NEXT_PUBLIC_META_PIXEL_ID: optionalNonEmpty,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

type RawPublicEnv = Record<string, string | undefined>;

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === '' ? undefined : value;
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
  const input: RawPublicEnv = {
    NEXT_PUBLIC_SITE_URL: emptyToUndefined(raw.NEXT_PUBLIC_SITE_URL),
    NEXT_PUBLIC_SUPABASE_URL: emptyToUndefined(raw.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: emptyToUndefined(
      raw.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: emptyToUndefined(
      raw.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    ),
    NEXT_PUBLIC_META_PIXEL_ID: emptyToUndefined(raw.NEXT_PUBLIC_META_PIXEL_ID),
  };

  const result = publicEnvSchema.safeParse(input);
  if (!result.success) {
    throw new Error(
      `Invalid public environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export const publicEnv: PublicEnv = parsePublicEnv();
