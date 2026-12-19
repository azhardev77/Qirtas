import Link from 'next/link';
import type { Metadata } from 'next';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';
import { getGuides } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Salah Guide & Khushu Checklist — Qirtas',
  description:
    'Structured Salah posture checklist, aadab, and khushu focus guide.',
};

export default function SalahGuidePage() {
  const guide = getGuides().salah;
  return (
    <CompanionChrome active="ramadan">
      <section className="mt-6">
        <Link
          href="/library"
          className="text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          ← Back to Library
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-5xl">
            {guide.title}
          </h1>
          {!guide.verified ? (
            <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-3 py-1 text-[10px] font-semibold uppercase text-gold">
              Pending review
            </span>
          ) : null}
        </div>
        <p className="mt-2 max-w-2xl text-sm text-muted">{guide.subtitle}</p>

        <div className="glass-card mt-6 rounded-[22px] p-5">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Niyyah
          </h2>
          <p className="mt-2 text-sm text-ink/90">{guide.niyyat}</p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="glass-card rounded-[22px] p-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Aadab
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {guide.aadab.map((line) => (
                <li
                  key={line}
                  className="rounded-xl bg-black/25 px-3.5 py-2.5 text-ink"
                >
                  {line}
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-card rounded-[22px] p-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Posture Structure Checklist
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {guide.checklist.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3.5 py-2.5 text-ink"
                >
                  <span>{item.label}</span>
                  {!item.verified ? (
                    <span className="text-[10px] uppercase text-gold">
                      Review
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="glass-card mt-4 rounded-[22px] p-5">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Khushu Tips
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {guide.khushuTips.map((tip) => (
              <li
                key={tip}
                className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-3 text-sm text-ink"
              >
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </CompanionChrome>
  );
}
