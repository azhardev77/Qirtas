'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabase/browser';

type Step = 'password' | 'enroll' | 'verify';

export function AdminLoginClient() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function advanceAfterAuth() {
    const supabase = createBrowserSupabaseClient();
    const { data: aalData } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalData?.currentLevel === 'aal2') {
      router.replace('/admin');
      router.refresh();
      return;
    }

    const { data: factors, error: listErr } =
      await supabase.auth.mfa.listFactors();
    if (listErr) {
      setError('Could not check MFA factors. Please sign in again.');
      return;
    }

    const verifiedTotp = factors.totp[0];
    if (verifiedTotp) {
      setFactorId(verifiedTotp.id);
      setStep('verify');
      return;
    }

    // Clean up any stale unverified TOTP factor before enrolling fresh
    for (const f of factors.all) {
      if (f.factor_type === 'totp' && f.status !== 'verified') {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
    }

    const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll(
      {
        factorType: 'totp',
        friendlyName: `Qirtas Admin ${Date.now()}`,
      },
    );
    if (enrollErr || !enrolled?.totp) {
      setError(enrollErr?.message ?? 'Failed to initialize TOTP enrollment.');
      return;
    }

    setFactorId(enrolled.id);
    setQrCode(enrolled.totp.qr_code);
    setSecret(enrolled.totp.secret);
    setStep('enroll');
  }

  useEffect(() => {
    let active = true;
    async function checkExistingSession() {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active || !user) return;
      await advanceAfterAuth();
    }
    void checkExistingSession();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInErr) {
        setError('Invalid email or password.');
        return;
      }
      await advanceAfterAuth();
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError('');
    try {
      const supabase = createBrowserSupabaseClient();
      const cleanCode = code.replace(/\s+/g, '');
      const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: cleanCode,
      });
      if (verifyErr) {
        setError('Invalid 6-digit authenticator code. Please try again.');
        return;
      }
      router.replace('/admin');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    setStep('password');
    setFactorId(null);
    setQrCode(null);
    setSecret(null);
    setCode('');
    setError('');
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col justify-center px-4 py-10">
      <div className="glass-shell rounded-[28px] p-6 sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-medium text-muted">
            Qirtas Admin
          </span>
          <Link
            href="/"
            className="text-xs text-muted underline underline-offset-4 hover:text-ink"
          >
            Back to site
          </Link>
        </div>

        <h1 className="mt-5 font-display text-3xl font-semibold text-ink">
          {step === 'password'
            ? 'Admin Sign In'
            : step === 'enroll'
              ? 'Set Up TOTP MFA'
              : 'Verify 6-Digit Code'}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {step === 'password'
            ? 'TOTP multi-factor verification (aal2) is required to manage planner uploads and comments.'
            : step === 'enroll'
              ? 'Scan this QR code with an authenticator app, then enter the 6-digit code below.'
              : 'Enter the current 6-digit code from your authenticator app to unlock /admin.'}
        </p>

        {step === 'password' ? (
          <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-muted"
              >
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/35 px-3.5 text-sm text-ink placeholder:text-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-muted"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/35 px-3.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyTotp} className="mt-6 space-y-4">
            {step === 'enroll' && qrCode ? (
              <div className="glass-card flex flex-col items-center gap-3 rounded-[20px] p-4">
                {/* Inline data-URL QR code generated dynamically by Supabase MFA cannot use next/image optimization */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrCode}
                  alt="TOTP Authenticator QR code"
                  className="h-44 w-44 rounded-xl bg-white p-2"
                />
                {secret ? (
                  <div className="w-full text-center">
                    <p className="text-xs text-muted">Manual setup key</p>
                    <p
                      data-testid="totp-secret"
                      className="mt-1 select-all break-all rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-xs text-ink"
                    >
                      {secret}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="admin-totp-code"
                className="block text-xs font-medium text-muted"
              >
                6-digit authenticator code
              </label>
              <input
                id="admin-totp-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/35 px-3.5 text-center font-mono text-lg tracking-widest text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow disabled:opacity-60"
            >
              {busy ? 'Verifying...' : 'Verify & Open Admin'}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[44px] w-full rounded-full border border-white/15 text-xs font-medium text-muted hover:text-ink"
            >
              Sign out / switch account
            </button>
          </form>
        )}

        {error ? (
          <p role="alert" className="mt-4 text-xs text-amberBright">
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
