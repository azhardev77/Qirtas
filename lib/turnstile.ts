import 'server-only';
import { requireEnv, serverEnv } from '@/lib/env';
import { assertLocalDriverAllowed } from '@/lib/local-mode';

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

let devWarningLogged = false;

type TurnstileVerifyResponse = {
  success: boolean;
  'error-codes'?: string[];
};

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp?: string,
): Promise<boolean> {
  const mode = serverEnv.TURNSTILE_MODE;

  if (mode === 'bypass') {
    assertLocalDriverAllowed('turnstile:bypass');
    if (!devWarningLogged) {
      devWarningLogged = true;
      console.warn(
        '[turnstile] TURNSTILE_MODE=bypass active under triple-lock local mode.',
      );
    }
    return true;
  }

  if (mode === 'verify') {
    const secret = requireEnv('TURNSTILE_SECRET_KEY');
    if (!token || token.trim() === '') {
      return false;
    }

    const body = new URLSearchParams({
      secret,
      response: token.trim(),
    });
    if (remoteIp && remoteIp !== 'unknown') {
      body.set('remoteip', remoteIp);
    }

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return false;
    }

    const data = (await response.json()) as TurnstileVerifyResponse;
    return data.success === true;
  }

  throw new Error(
    `Turnstile misconfigured: TURNSTILE_MODE must be "bypass" or "verify" (got "${mode ?? ''}").`,
  );
}
