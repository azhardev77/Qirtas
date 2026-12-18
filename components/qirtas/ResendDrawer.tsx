'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { publicEnv } from '@/lib/env.public';
import { CloseIcon } from './icons';

type ResendDrawerProps = {
  open: boolean;
  onClose: () => void;
};

export function ResendDrawer({ open, onClose }: ResendDrawerProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<
    'idle' | 'loading' | 'success' | 'error'
  >('idle');
  const [message, setMessage] = useState('');
  const turnstileSiteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('loading');
    setMessage('');

    try {
      const response = await fetch('/api/resend-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setStatus('error');
        setMessage(
          data.error === 'rate_limited'
            ? 'Too many resend requests. Please wait a few minutes.'
            : 'Could not process the request right now. Please try again.',
        );
        return;
      }

      setStatus('success');
      setMessage(
        data.message ??
          'If an eligible account exists, a new download link has been sent.',
      );
      setEmail('');
    } catch {
      setStatus('error');
      setMessage('Network error. Please try again shortly.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="resend-drawer-title"
        className="glass-shell flex h-full w-full max-w-[400px] flex-col p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="resend-drawer-title"
            className="font-display text-2xl font-semibold text-ink"
          >
            Resend Download Link
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resend drawer"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted">
          Enter the email address you used previously. If an eligible account
          exists, we will send a fresh download link.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="resend-email"
              className="block text-xs font-medium text-muted"
            >
              Email address
            </label>
            <input
              id="resend-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/30 px-3.5 text-sm text-ink placeholder:text-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
            />
          </div>

          {turnstileSiteKey ? (
            <div
              className="cf-turnstile"
              data-sitekey={turnstileSiteKey}
              aria-label="Bot verification"
            />
          ) : null}

          <button
            type="submit"
            disabled={status === 'loading'}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright disabled:opacity-60"
          >
            {status === 'loading' ? 'Sending...' : 'Request New Link'}
          </button>

          {status === 'success' && message ? (
            <p
              role="status"
              className="text-xs leading-relaxed text-statusMint"
            >
              {message}
            </p>
          ) : null}

          {status === 'error' && message ? (
            <p
              role="alert"
              className="text-xs leading-relaxed text-amberBright"
            >
              {message}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
