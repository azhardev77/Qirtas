'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { publicEnv } from '@/lib/env.public';

export function SubscribeForm() {
  const [email, setEmail] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(
    undefined,
  );
  const [status, setStatus] = useState<
    'idle' | 'loading' | 'success' | 'error'
  >('idle');
  const [feedback, setFeedback] = useState('');

  const turnstileSiteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('loading');
    setFeedback('');

    try {
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          marketingConsent,
          consentVersion: '2026-12',
          source: 'landing_bento',
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setStatus('error');
        if (data.error === 'rate_limited') {
          setFeedback(
            'Too many requests. Please wait a few minutes and try again.',
          );
        } else if (data.error === 'invalid_input') {
          setFeedback('Please enter a valid email address.');
        } else if (data.error === 'verification_failed') {
          setFeedback('Verification failed. Please refresh and try again.');
        } else {
          setFeedback(
            'Could not send the link right now. Please try again shortly.',
          );
        }
        return;
      }

      setStatus('success');
      setFeedback(
        data.message ??
          'If your email is eligible, your planner link is on the way.',
      );
      setEmail('');
      setTurnstileToken(undefined);
    } catch {
      setStatus('error');
      setFeedback(
        'Network error while sending the link. Please try again shortly.',
      );
    }
  }

  return (
    <form
      id="subscribe"
      onSubmit={handleSubmit}
      className="glass-card rounded-[22px] p-4 sm:p-5"
      aria-labelledby="subscribe-heading"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="subscribe-heading"
          className="font-body text-base font-semibold text-ink"
        >
          Optional: save link or updates by email
        </h2>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
          <span
            className="h-2 w-2 rounded-full bg-statusMint"
            aria-hidden="true"
          />
          Optional
        </span>
      </div>
      <p className="mt-1.5 text-xs text-muted">
        Not required to read or download — open PDFs directly on{' '}
        <Link
          href="/posts"
          className="text-ink underline underline-offset-4 hover:text-amberBright"
        >
          /posts
        </Link>
        .
      </p>

      <label
        htmlFor="subscribe-email"
        className="mt-3 block text-xs font-medium text-muted"
      >
        Email address
      </label>
      <input
        id="subscribe-email"
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/30 px-3.5 text-sm text-ink placeholder:text-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
      />

      <div className="mt-3 flex items-start gap-2.5">
        <input
          id="subscribe-marketing-consent"
          type="checkbox"
          checked={marketingConsent}
          onChange={(e) => setMarketingConsent(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 rounded border-white/25 bg-black/30 accent-amberBright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
        />
        <label
          htmlFor="subscribe-marketing-consent"
          className="text-xs leading-relaxed text-muted"
        >
          Optional: send me seasonal planner updates and Ramadan reminders. Your
          email is used to deliver the PDF link under our{' '}
          <Link
            href="/privacy"
            className="text-ink underline underline-offset-4 hover:text-amberBright"
          >
            Privacy Policy
          </Link>
          .
        </label>
      </div>

      {turnstileSiteKey ? (
        <div
          className="cf-turnstile mt-3"
          data-sitekey={turnstileSiteKey}
          aria-label="Bot verification"
        />
      ) : null}

      <button
        type="submit"
        disabled={status === 'loading'}
        className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === 'loading' ? 'Sending...' : 'Save Link by Email'}
      </button>

      {status === 'success' && feedback ? (
        <p
          role="status"
          className="mt-3 text-xs leading-relaxed text-statusMint"
        >
          {feedback}
        </p>
      ) : null}

      {status === 'error' && feedback ? (
        <p
          role="alert"
          className="mt-3 text-xs leading-relaxed text-amberBright"
        >
          {feedback}
        </p>
      ) : null}
    </form>
  );
}
