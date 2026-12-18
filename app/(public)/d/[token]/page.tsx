import type { Metadata } from 'next';
import { DownloadConfirmButton } from '@/components/landing/download-confirm-button';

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
    <div className="min-h-screen bg-canvas text-ink">
      <main className="mx-auto flex min-h-screen max-w-[500px] flex-col items-center justify-center px-6 py-16 text-center">
        <div className="w-full rounded-2xl border border-hairline bg-surface px-6 py-10">
          <p lang="ar" dir="rtl" className="mb-4 font-arabic text-xl text-gold">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">
            Confirm Your Download
          </h1>
          <p className="mt-4 font-body text-sm leading-relaxed text-muted">
            Click below to generate your temporary download link. Opening this
            page does not use up a download attempt.
          </p>
          <DownloadConfirmButton token={token} />
        </div>
      </main>
    </div>
  );
}
