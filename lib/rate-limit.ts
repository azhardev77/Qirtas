import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { serverEnv } from '@/lib/env';

type WindowUnit = 's' | 'm' | 'h' | 'd';
export type RateLimitWindow = `${number} ${WindowUnit}`;

export type RateLimitConfig = {
  name: string;
  limit: number;
  windowMs: number;
  windowText: RateLimitWindow;
};

export type RateLimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
};

const SUBSCRIBE_IP_LIMIT: RateLimitConfig = {
  name: 'subscribe:ip',
  limit: 10,
  windowMs: 15 * 60 * 1000,
  windowText: '15 m',
};

const SUBSCRIBE_EMAIL_LIMIT: RateLimitConfig = {
  name: 'subscribe:email',
  limit: 3,
  windowMs: 15 * 60 * 1000,
  windowText: '15 m',
};

const RESEND_IP_LIMIT: RateLimitConfig = {
  name: 'resend:ip',
  limit: 5,
  windowMs: 15 * 60 * 1000,
  windowText: '15 m',
};

const RESEND_EMAIL_LIMIT: RateLimitConfig = {
  name: 'resend:email',
  limit: 2,
  windowMs: 15 * 60 * 1000,
  windowText: '15 m',
};

const upstashLimiters = new Map<string, Ratelimit>();
const inMemoryWindows = new Map<string, number[]>();
let devWarningLogged = false;

function getUpstashLimiter(config: RateLimitConfig): Ratelimit | null {
  const url = serverEnv.UPSTASH_REDIS_REST_URL;
  const token = serverEnv.UPSTASH_REDIS_REST_TOKEN;

  if (!url && !token) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Rate limiter misconfigured: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production.',
      );
    }
    if (!devWarningLogged) {
      devWarningLogged = true;
      console.warn(
        '[rate-limit] Upstash env vars unset; using in-memory sliding-window limiter for development/test only.',
      );
    }
    return null;
  }

  if (!url || !token) {
    throw new Error(
      'Rate limiter misconfigured: both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set together.',
    );
  }

  let limiter = upstashLimiters.get(config.name);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: Ratelimit.slidingWindow(config.limit, config.windowText),
      prefix: `qirtas:${config.name}`,
    });
    upstashLimiters.set(config.name, limiter);
  }
  return limiter;
}

function checkInMemory(
  key: string,
  config: RateLimitConfig,
  now = Date.now(),
): RateLimitResult {
  const bucketKey = `${config.name}:${key}`;
  const cutoff = now - config.windowMs;
  const timestamps = (inMemoryWindows.get(bucketKey) ?? []).filter(
    (ts) => ts > cutoff,
  );

  if (timestamps.length >= config.limit) {
    const oldest = timestamps[0] ?? now;
    inMemoryWindows.set(bucketKey, timestamps);
    return {
      success: false,
      limit: config.limit,
      remaining: 0,
      reset: oldest + config.windowMs,
    };
  }

  timestamps.push(now);
  inMemoryWindows.set(bucketKey, timestamps);
  return {
    success: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - timestamps.length),
    reset: (timestamps[0] ?? now) + config.windowMs,
  };
}

export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const upstash = getUpstashLimiter(config);
  if (!upstash) {
    return checkInMemory(identifier, config);
  }

  const res = await upstash.limit(identifier);
  return {
    success: res.success,
    limit: res.limit,
    remaining: res.remaining,
    reset: res.reset,
  };
}

export async function limitSubscribe(
  ip: string,
  normalizedEmail: string,
): Promise<RateLimitResult> {
  const ipRes = await checkRateLimit(ip, SUBSCRIBE_IP_LIMIT);
  if (!ipRes.success) return ipRes;
  return checkRateLimit(normalizedEmail, SUBSCRIBE_EMAIL_LIMIT);
}

export async function limitResendLink(
  ip: string,
  normalizedEmail: string,
): Promise<RateLimitResult> {
  const ipRes = await checkRateLimit(ip, RESEND_IP_LIMIT);
  if (!ipRes.success) return ipRes;
  return checkRateLimit(normalizedEmail, RESEND_EMAIL_LIMIT);
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function resetInMemoryRateLimitForTests(): void {
  inMemoryWindows.clear();
  devWarningLogged = false;
}
