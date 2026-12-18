import type { Metadata } from 'next';
import Link from 'next/link';
import { DownloadConfirmButton } from '@/components/landing/download-confirm-button';
import { GeometricStarIcon } from '@/components/qirtas/icons';

export const metadata: Metadata = {
  title: 'Confirm Your Download — Qirtas',
  robots: { index: false, follow: false },
};

type DownloadTokenPageProps = {
  params: Promise<{ token: string }>;
};

export default async function DownloadTokenPage({
  params,
}: DownloadTokenPageProps) {
  const { token } = await params;

  return (
    <div className="min-h-screen px-4 py-12 sm:px-6">
      <main className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-[500px] flex-col items-center justify-center text-center">
        <div className="glass-shell w-full rounded-[28px] p-7 sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-black/25 text-gold">
            <GeometricStarIcon className="h-6 w-6" />
          </div>

          <p lang="ar" dir="rtl" className="mt-5 font-arabic text-xl text-gold">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>

          <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Confirm Your Download
          </h1>

          <p className="mt-4 font-body text-sm leading-relaxed text-muted">
            Click below to generate your temporary download link. Opening this
            page does not use up a download attempt.
          </p>

          <DownloadConfirmButton token={token} />

          <div className="mt-8 border-t border-white/10 pt-5 text-xs text-muted">
            <Link
              href="/"
              className="underline underline-offset-4 hover:text-ink"
            >
              Return to Qirtas
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
