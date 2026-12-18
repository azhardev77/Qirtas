'use client';

import { useState } from 'react';
import { ChevronDownIcon } from './icons';

const FAQS = [
  {
    id: 'faq-free',
    q: 'Is the 2026–2027 Qirtas planner really free?',
    a: 'Yes. This edition is completely free for personal use — no payment, no checkout, and no credit card required.',
  },
  {
    id: 'faq-devices',
    q: 'Which tablets and PDF apps work best?',
    a: 'Any PDF annotation app that supports internal hyperlinks works, including GoodNotes 6, Notability, Samsung Notes, Xodo, Kilonotes, and Apple Books on iPad, Android tablets, or desktop.',
  },
  {
    id: 'faq-privacy',
    q: 'Does my worship progress get sent to a server?',
    a: 'No. The Worship Rhythm chart, My Goals percentages, and Ramadan Target donut are stored strictly inside your own browser via localStorage. You can export or reset them anytime.',
  },
  {
    id: 'faq-expired',
    q: 'What if my download link expires or stops working?',
    a: 'Each personal link lasts 7 days and supports up to 5 downloads. Use the Resend Link drawer anytime to request a fresh link.',
  },
];

export function FaqAccordion() {
  const [openId, setOpenId] = useState<string | null>('faq-free');

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mt-12 scroll-mt-8"
    >
      <h2
        id="faq-heading"
        className="font-display text-2xl font-semibold text-ink sm:text-3xl"
      >
        Free Edition FAQ
      </h2>

      <div className="mt-5 space-y-2.5">
        {FAQS.map((item) => {
          const isOpen = openId === item.id;
          const panelId = `faq-panel-${item.id}`;
          return (
            <div key={item.id} className="glass-card rounded-[18px]">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-sm font-medium text-ink transition-colors hover:text-amberBright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amberBright"
              >
                <span>{item.q}</span>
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
                className="border-t border-white/10 px-5 py-3.5 text-sm leading-relaxed text-muted"
              >
                {item.a}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
