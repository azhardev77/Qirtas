'use client';

import { useState } from 'react';
import { ChevronDownIcon } from './icons';

const MODULES = [
  {
    id: 'm1',
    title: '01. Niyyah & Annual Overview (2026–2027)',
    detail:
      'Set spiritual priorities for the year with quarterly anchors and hyperlinks.',
  },
  {
    id: 'm2',
    title: '02. Dated Monthly Tabs (12 Months)',
    detail:
      'Tap any month from the index bar to jump between Gregorian and Hijri dates.',
  },
  {
    id: 'm3',
    title: '03. Undated Reusable Templates',
    detail:
      'Clean undated monthly, weekly, and daily pages for use in any year.',
  },
  {
    id: 'm4',
    title: '04. 53-Week Rhythm Planner',
    detail:
      'Structured weekly spreads pairing obligations with worship focus blocks.',
  },
  {
    id: 'm5',
    title: '05. Daily Salah & Sunnah Log',
    detail:
      'Track all five fard prayers, sunnah prayers, Witr, and Tahajjud quietly.',
  },
  {
    id: 'm6',
    title: '06. 30-Juz Quran Khatam Tracker',
    detail:
      'Visual map for marking recitation, revision, and tafsir reflections.',
  },
  {
    id: 'm7',
    title: '07. Surah Memorization Index',
    detail: 'Track new ayat, murajaah cycles, and confidence notes.',
  },
  {
    id: 'm8',
    title: '08. Ramadan 30-Day Companion',
    detail:
      'Dedicated fasting, suhoor, iftar, charity, and taraweeh tracking pages.',
  },
  {
    id: 'm9',
    title: '09. Last Ten Nights Blueprint',
    detail:
      'Focused planning spreads for Laylatul Qadr odd nights and quiet dua.',
  },
  {
    id: 'm10',
    title: '10. Morning & Evening Adhkar',
    detail: 'Minimal checklists keeping daily remembrance accessible offline.',
  },
  {
    id: 'm11',
    title: '11. Personal Dua Notebook',
    detail:
      'Tabbed space categorized for self, parents, family, and the ummah.',
  },
  {
    id: 'm12',
    title: '12. Voluntary Fasts Calendar',
    detail: 'Track Mondays, Thursdays, Ayyamul Bid, Shawwal, and Arafah.',
  },
  {
    id: 'm13',
    title: '13. Sadaqah & Charity Log',
    detail:
      'Private personal notes for ongoing charity and Zakat planning reminders.',
  },
  {
    id: 'm14',
    title: '14. Jumuah Weekly Checklist',
    detail:
      'Simple Friday sunnah checklist including Surah Al-Kahf and salawat.',
  },
  {
    id: 'm15',
    title: '15. Islamic Reading & Lecture Notes',
    detail: 'Structured Cornell-style pages for books, halaqas, and khutbahs.',
  },
  {
    id: 'm16',
    title: '16. End-of-Year Muhasabah Review',
    detail:
      'Gentle guided self-reflection to close the year with gratitude and clarity.',
  },
];

export function ModulesAccordion() {
  const [openId, setOpenId] = useState<string | null>('m1');

  return (
    <section
      id="modules"
      aria-labelledby="modules-heading"
      className="mt-12 scroll-mt-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="modules-heading"
            className="font-display text-2xl font-semibold text-ink sm:text-3xl"
          >
            All 16 Hyperlinked Modules
          </h2>
          <p className="mt-1 text-sm text-muted">
            Included together in the free 2026–2027 edition PDF.
          </p>
        </div>
        <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-ink">
          16 / 16 Included
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {MODULES.map((item) => {
          const isOpen = openId === item.id;
          const panelId = `panel-${item.id}`;
          return (
            <div key={item.id} className="glass-card rounded-[18px]">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-ink transition-colors hover:text-amberBright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amberBright"
              >
                <span>{item.title}</span>
                <ChevronDownIcon
                  className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-amberBright' : ''
                  }`}
                />
              </button>
              <div
                id={panelId}
                role="region"
                hidden={!isOpen}
                className="border-t border-white/10 px-4 py-3 text-xs leading-relaxed text-muted"
              >
                {item.detail}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
