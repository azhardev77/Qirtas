import Link from 'next/link';
import type { Metadata } from 'next';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';
import { getSeerahTimeline } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Seerah Timeline — Qirtas',
  description:
    'Chronological Seerah milestone slots pending scholarly review by @Propheticechoes.',
};

export default function SeerahPage() {
  const timeline = getSeerahTimeline();
  return (
    <CompanionChrome active="posts">
      <section className="mt-6">
        <Link
          href="/library"
          className="text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          ← Back to Library
        </Link>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-5xl">
          Seerah Timeline
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Chronological vertical outline — verified dates and primary citations
          are held pending review by @Propheticechoes.
        </p>

        <ol className="mt-6 space-y-4 border-l-2 border-amberBright/35 pl-5">
          {timeline.map((item) => (
            <li
              key={item.id}
              className="glass-card relative rounded-[22px] p-5"
            >
              <span
                aria-hidden="true"
                className="absolute -left-[29px] top-6 h-3.5 w-3.5 rounded-full border-2 border-amberInk bg-amberBright"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-gold">
                  {item.period}
                </span>
                {!item.verified ? (
                  <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-gold">
                    Pending review
                  </span>
                ) : null}
              </div>
              <h2 className="mt-2 font-display text-2xl font-semibold text-ink">
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink/90">
                {item.summary}
              </p>
              <p className="mt-2 text-[11px] text-muted">{item.citation}</p>
            </li>
          ))}
        </ol>
      </section>
    </CompanionChrome>
  );
}
