import type { Metadata } from 'next';
import Link from 'next/link';
import { GeometricStarIcon } from '@/components/qirtas/icons';

import {
  AUTHOR_CREDIT_DISPLAY,
  SADAQAH_JARIYAH_NOTICE,
} from '@/lib/file-validation';

export const metadata: Metadata = {
  title: 'Privacy Policy — Qirtas',
  description:
    'How Qirtas handles your email, consent preferences, and device-only worship tracking data.',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen px-4 py-10 sm:px-6 lg:py-14">
      <main className="glass-shell mx-auto max-w-[760px] rounded-[28px] p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-display text-2xl font-semibold text-ink hover:text-amberBright"
          >
            <GeometricStarIcon className="h-5 w-5 text-gold" />
            Qirtas
          </Link>
          <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-ink">
            Free Edition
          </span>
        </div>

        <h1 className="mt-8 font-display text-3xl font-semibold text-ink sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2 text-xs text-muted">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted">
          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              1. Free Product &amp; Minimal Data
            </h2>
            <p className="mt-2">
              Qirtas is a free digital planner with no payments, checkout forms,
              or payment-card collection. No email is required to read or
              download PDFs on{' '}
              <Link
                href="/posts"
                className="text-ink underline underline-offset-4"
              >
                /posts
              </Link>
              . We collect an email address only if you optionally submit it to
              save a download link or request seasonal updates.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              2. Transactional Delivery vs. Optional Marketing Consent
            </h2>
            <p className="mt-2">
              Your email is processed to deliver the planner link you explicitly
              request (transactional delivery). Seasonal planner updates and
              Ramadan reminders are sent only if you opt in by checking the
              optional marketing consent box. That checkbox starts unchecked by
              default, and declining it never blocks your free download.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              3. Device-Only Worship Tracking (localStorage)
            </h2>
            <p className="mt-2">
              Your Worship Rhythm chart, Daily Salah percentages, and Ramadan
              Quran 30-Juz progress are saved strictly in your own browser via{' '}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-ink">
                localStorage
              </code>
              . This tracker data is never transmitted to or stored on Qirtas
              servers. You can reset, export, or replace it anytime from the
              goal log modal.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              4. Security &amp; Download Tokens
            </h2>
            <p className="mt-2">
              Download tokens are stored only as SHA-256 hashes with a 7-day
              expiry and 5-download cap. Download pages set{' '}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-ink">
                Referrer-Policy: no-referrer
              </code>
              ,{' '}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-ink">
                Cache-Control: no-store
              </code>
              , and{' '}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-ink">
                noindex, nofollow
              </code>
              . Opening a link does not consume a download until you confirm.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              5. Your Rights (GDPR &amp; India DPDP)
            </h2>
            <p className="mt-2">
              Under the EU/UK GDPR and India&apos;s Digital Personal Data
              Protection Act (DPDP), you may request access, correction,
              withdrawal of marketing consent, or erasure of your email record
              at any time by replying to any planner delivery email. Hard
              bounces and spam complaints are automatically suppressed.
            </p>
          </section>
        </div>

        <footer className="mt-10 space-y-2 border-t border-white/10 pt-5 text-xs text-muted">
          <p>
            <strong className="text-ink">{AUTHOR_CREDIT_DISPLAY}</strong> —{' '}
            {SADAQAH_JARIYAH_NOTICE}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/" className="text-ink underline underline-offset-4">
              Back to Qirtas
            </Link>
            <Link
              href="/terms"
              className="text-ink underline underline-offset-4"
            >
              Terms of Use
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
