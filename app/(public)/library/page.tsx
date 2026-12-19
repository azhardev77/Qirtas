import Link from 'next/link';
import type { Metadata } from 'next';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';

export const metadata: Metadata = {
  title: 'Explore Library — Qirtas',
  description:
    'Unified hub for Du’as, Salah & Itikaf guides, Sunnah fasts, 99 Names index, Seerah timeline, Prophets’ stories, planners, and contact.',
};

const LIBRARY_SECTIONS = [
  {
    href: '/duas',
    title: "Du'as & Dhikr Library",
    desc: 'Searchable categories with copy buttons and honest review badges.',
    badge: 'Library',
  },
  {
    href: '/guides/salah',
    title: 'Salah & Khushu Guide',
    desc: 'Posture structure slots, niyyah, aadab, and calm presence tips.',
    badge: 'Guide',
  },
  {
    href: '/guides/itikaf',
    title: 'Itikaf Guide',
    desc: 'Niyyah, aadab, and practical preparation checklist.',
    badge: 'Guide',
  },
  {
    href: '/guides/sunnah-fasts',
    title: 'Sunnah Roze Tracker',
    desc: 'Shawwal ke 6, Arafah, Ashura, and Monday–Thursday log.',
    badge: 'Tracker',
  },
  {
    href: '/library/names',
    title: '99 Names of Allah Index',
    desc: 'Daily IST highlight and searchable 99 editable index slots.',
    badge: 'Reference',
  },
  {
    href: '/library/seerah',
    title: 'Seerah Timeline',
    desc: 'Chronological milestone slots pending scholarly review.',
    badge: 'Reference',
  },
  {
    href: '/library/prophets',
    title: "Prophets' Stories Index",
    desc: 'Short-story cards and calm reader panel.',
    badge: 'Reference',
  },
  {
    href: '/ramadan/rescue',
    title: 'Ramadan Rescue Page',
    desc: 'Calm 5-minute reset when your day slips off plan.',
    badge: 'Companion',
  },
  {
    href: '/ramadan/sisters',
    title: 'Behnon ke liye Page',
    desc: 'Respectful worship alternatives and private missed-fasts log.',
    badge: 'Companion',
  },
  {
    href: '/posts',
    title: 'Free Clickable PDFs',
    desc: 'Read inline or download Ramadan & Tahajjud PDFs directly.',
    badge: 'PDFs',
  },
  {
    href: '/tahajjud',
    title: 'Tahajjud Hub',
    desc: 'Last-third night calculator, du’a slots, and 30-night tracker.',
    badge: 'Companion',
  },
  {
    href: '/contact',
    title: 'Contact & Feedback',
    desc: 'Send content corrections, suggestions, bugs, or du’a requests.',
    badge: 'Support',
  },
];

export default function LibraryPage() {
  return (
    <CompanionChrome active="posts">
      <section className="mt-6">
        <h1 className="font-display text-3xl font-semibold text-ink sm:text-5xl">
          Explore Qirtas Library
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Everything free, no signup required, no email wall. Unverified
          religious citation slots stay transparently marked pending review by
          @Propheticechoes.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LIBRARY_SECTIONS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="glass-card flex flex-col justify-between rounded-[22px] p-5 transition-colors hover:border-amberBright/60"
            >
              <div>
                <span className="inline-block rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">
                  {item.badge}
                </span>
                <h2 className="mt-3 font-display text-2xl font-semibold text-ink">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  {item.desc}
                </p>
              </div>
              <span className="mt-4 text-xs font-semibold text-amberBright">
                Open →
              </span>
            </Link>
          ))}
        </div>
      </section>
    </CompanionChrome>
  );
}
