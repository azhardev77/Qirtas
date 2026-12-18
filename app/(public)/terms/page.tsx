import type { Metadata } from 'next';
import Link from 'next/link';
import { GeometricStarIcon } from '@/components/qirtas/icons';

import {
  AUTHOR_CREDIT_DISPLAY,
  SADAQAH_JARIYAH_NOTICE,
} from '@/lib/file-validation';

export const metadata: Metadata = {
  title: 'Terms of Use — Qirtas',
  description:
    'Free personal-use license and usage terms for the Qirtas 2026–2027 Digital Islamic Planner.',
};

export default function TermsPage() {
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
            Personal-Use License
          </span>
        </div>

        <h1 className="mt-8 font-display text-3xl font-semibold text-ink sm:text-4xl">
          Terms of Use
        </h1>
        <p className="mt-2 text-xs text-muted">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted">
          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              1. Free Personal-Use License
            </h2>
            <p className="mt-2">
              The Qirtas 2026–2027 dated and undated PDF planner is provided
              free of charge for your personal, non-commercial use across your
              own tablets, phones, and computers. You may print copies strictly
              for personal or household use.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              2. No Resale or Redistribution
            </h2>
            <p className="mt-2">
              {SADAQAH_JARIYAH_NOTICE} You may share Qirtas freely for personal
              benefit, but you may not sell, resell, or redistribute it under
              your own name or inside commercial bundles.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              3. Download Link Limits &amp; Abuse Prevention
            </h2>
            <p className="mt-2">
              Personal download links expire after 7 days and allow up to 5
              downloads to protect hosting capacity and keep Qirtas free. Rate
              limits and automated verification apply to subscription and resend
              endpoints.
            </p>
          </section>

          <section>
            <h2 className="font-body text-base font-semibold text-ink">
              4. Provided &ldquo;As Is&rdquo;
            </h2>
            <p className="mt-2">
              Hijri dates may vary by local moon sighting. Please verify prayer
              times, fasting days, and Islamic calendar dates against your local
              masjid or trusted scholarly authority. Qirtas is provided
              &ldquo;as is&rdquo; without warranties of any kind.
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
              href="/privacy"
              className="text-ink underline underline-offset-4"
            >
              Privacy Policy
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
