'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import guides from '@/data/content/guides.json';
import {
  createDefaultCompanionState,
  loadCompanionState,
  saveCompanionState,
  type QirtasCompanionState,
} from '@/lib/progress-store';
import { CompanionChrome } from './CompanionChrome';

export function SistersGuideClient() {
  const [state, setState] = useState<QirtasCompanionState>(() =>
    createDefaultCompanionState(),
  );

  useEffect(() => {
    setState(loadCompanionState());
  }, []);

  function update(
    updater: (prev: QirtasCompanionState) => QirtasCompanionState,
  ) {
    setState((prev) => saveCompanionState(updater(prev)));
  }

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
          {guides.sisters.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          {guides.sisters.subtitle}
        </p>

        <p className="mt-4 rounded-2xl border border-amberBright/35 bg-amberBright/10 px-4 py-3 text-xs text-ink">
          {guides.sisters.reviewNote}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {guides.sisters.alternatives.map((alt) => {
            const checked = Boolean(state.sistersChecklist[alt.id]);
            return (
              <button
                key={alt.id}
                type="button"
                aria-pressed={checked}
                onClick={() =>
                  update((prev) => ({
                    ...prev,
                    sistersChecklist: {
                      ...prev.sistersChecklist,
                      [alt.id]: !checked,
                    },
                  }))
                }
                className={`glass-card flex min-h-[110px] flex-col items-start justify-between rounded-[22px] p-5 text-left transition-colors ${
                  checked ? 'border-statusTeal/70 bg-statusTeal/10' : ''
                }`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <h2 className="font-body text-base font-semibold text-ink">
                    {alt.title}
                  </h2>
                  <span className="text-xs text-statusTeal">
                    {checked ? '✓ Logged' : '○ Log'}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {alt.detail}
                </p>
              </button>
            );
          })}
        </div>

        <div className="glass-card mt-6 rounded-[22px] p-5">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Missed Fasts Log (Private, Device-Only)
          </h2>
          <p className="mt-1 text-xs text-muted">
            Count saved only in this browser&apos;s localStorage.
          </p>
          <div className="mt-4 flex items-center gap-4">
            <button
              type="button"
              aria-label="Decrease missed fasts count"
              onClick={() =>
                update((prev) => ({
                  ...prev,
                  sistersMissedFasts: Math.max(0, prev.sistersMissedFasts - 1),
                }))
              }
              className="min-h-[48px] min-w-[48px] rounded-full border border-white/15 text-lg text-ink"
            >
              −
            </button>
            <span className="min-w-[60px] text-center text-3xl font-semibold tabular-nums text-ink">
              {state.sistersMissedFasts}
            </span>
            <button
              type="button"
              aria-label="Increase missed fasts count"
              onClick={() =>
                update((prev) => ({
                  ...prev,
                  sistersMissedFasts: Math.min(30, prev.sistersMissedFasts + 1),
                }))
              }
              className="min-h-[48px] min-w-[48px] rounded-full bg-amberBright text-lg font-bold text-amberInk"
            >
              +
            </button>
          </div>
        </div>
      </section>
    </CompanionChrome>
  );
}
