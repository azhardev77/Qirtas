'use client';

import Link from 'next/link';
import { useState } from 'react';
import guides from '@/data/content/guides.json';
import { CompanionChrome } from './CompanionChrome';

export function RescueGuideClient() {
  const [doneIds, setDoneIds] = useState<Record<string, boolean>>({});

  return (
    <CompanionChrome active="ramadan">
      <section className="mt-6">
        <Link
          href="/ramadan"
          className="text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          ← Back to Ramadan Tracker
        </Link>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-5xl">
          {guides.rescue.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          {guides.rescue.subtitle}
        </p>

        <div className="glass-card mt-6 space-y-3 rounded-[22px] p-5">
          {guides.rescue.steps.map((step, idx) => {
            const checked = Boolean(doneIds[step.id]);
            return (
              <button
                key={step.id}
                type="button"
                aria-pressed={checked}
                onClick={() =>
                  setDoneIds((prev) => ({ ...prev, [step.id]: !checked }))
                }
                className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors ${
                  checked
                    ? 'border-statusMint bg-statusMint/20 text-ink'
                    : 'border-white/15 bg-black/25 text-ink hover:border-amberBright/60'
                }`}
              >
                <span>
                  <strong className="mr-2 text-amberBright">{idx + 1}.</strong>
                  {step.label}
                </span>
                <span aria-hidden="true" className="shrink-0">
                  {checked ? '✓' : '○'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </CompanionChrome>
  );
}
