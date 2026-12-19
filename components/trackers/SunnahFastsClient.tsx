'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';
import { getTodayIST } from '@/lib/dates';
import {
  createDefaultCompanionState,
  loadCompanionState,
  saveCompanionState,
  type QirtasCompanionState,
} from '@/lib/progress-store';

type SunnahFastsGuideProp = {
  title: string;
  subtitle: string;
  reviewNote: string;
  sections: Array<{
    id: string;
    title: string;
    note: string;
    verified: boolean;
  }>;
};

export function SunnahFastsClient({ guide }: { guide: SunnahFastsGuideProp }) {
  const [state, setState] = useState<QirtasCompanionState>(() =>
    createDefaultCompanionState(),
  );
  const [newDate, setNewDate] = useState('2026-12-19');

  useEffect(() => {
    setNewDate(getTodayIST());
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
          href="/library"
          className="text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          ← Back to Library
        </Link>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-5xl">
          {guide.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">{guide.subtitle}</p>

        <p className="mt-4 rounded-2xl border border-amberBright/35 bg-amberBright/10 px-4 py-3 text-xs text-ink">
          {guide.reviewNote}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Shawwal 6 */}
          <div className="glass-card rounded-[22px] p-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Shawwal ke 6 Roze
            </h2>
            <p className="mt-1 text-xs text-muted">
              {guide.sections.find((s) => s.id === 'shawwal')?.note}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {state.sunnahFasts.shawwal.map((done, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`shawwal-fast-${idx + 1}`}
                  aria-pressed={done}
                  onClick={() =>
                    update((prev) => {
                      const next = [...prev.sunnahFasts.shawwal];
                      next[idx] = !next[idx];
                      return {
                        ...prev,
                        sunnahFasts: { ...prev.sunnahFasts, shawwal: next },
                      };
                    })
                  }
                  className={`min-h-[48px] rounded-xl border text-xs font-semibold ${
                    done
                      ? 'border-amberBright bg-amberBright text-amberInk'
                      : 'border-white/15 bg-black/25 text-ink'
                  }`}
                >
                  Day {idx + 1} {done ? '✓' : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Arafah & Ashura */}
          <div className="glass-card rounded-[22px] p-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Arafah &amp; Ashura
            </h2>
            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                aria-pressed={state.sunnahFasts.arafah}
                onClick={() =>
                  update((prev) => ({
                    ...prev,
                    sunnahFasts: {
                      ...prev.sunnahFasts,
                      arafah: !prev.sunnahFasts.arafah,
                    },
                  }))
                }
                className={`flex min-h-[50px] w-full items-center justify-between rounded-xl border px-4 text-xs font-semibold ${
                  state.sunnahFasts.arafah
                    ? 'border-statusTeal bg-statusTeal text-amberInk'
                    : 'border-white/15 bg-black/25 text-ink'
                }`}
              >
                <span>Day of Arafah</span>
                <span>{state.sunnahFasts.arafah ? '✓' : '○'}</span>
              </button>

              {state.sunnahFasts.ashura.map((done, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-pressed={done}
                  onClick={() =>
                    update((prev) => {
                      const next = [...prev.sunnahFasts.ashura];
                      next[idx] = !next[idx];
                      return {
                        ...prev,
                        sunnahFasts: { ...prev.sunnahFasts, ashura: next },
                      };
                    })
                  }
                  className={`flex min-h-[50px] w-full items-center justify-between rounded-xl border px-4 text-xs font-semibold ${
                    done
                      ? 'border-statusTeal bg-statusTeal text-amberInk'
                      : 'border-white/15 bg-black/25 text-ink'
                  }`}
                >
                  <span>Ashura Day {idx + 1}</span>
                  <span>{done ? '✓' : '○'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Monday–Thursday log */}
        <div className="glass-card mt-4 rounded-[22px] p-5">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Monday &amp; Thursday Fast Log
          </h2>
          <p className="mt-1 text-xs text-muted">
            Log weekly voluntary fast dates privately on this device.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              type="date"
              aria-label="Voluntary fast date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-white/15 bg-black/35 px-3 text-xs text-ink [color-scheme:dark]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newDate) return;
                update((prev) => ({
                  ...prev,
                  sunnahFasts: {
                    ...prev.sunnahFasts,
                    monThuDates: prev.sunnahFasts.monThuDates.includes(newDate)
                      ? prev.sunnahFasts.monThuDates
                      : [...prev.sunnahFasts.monThuDates, newDate].sort(),
                  },
                }));
              }}
              className="min-h-[44px] rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk"
            >
              Log Date
            </button>
          </div>
          {state.sunnahFasts.monThuDates.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {state.sunnahFasts.monThuDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    update((prev) => ({
                      ...prev,
                      sunnahFasts: {
                        ...prev.sunnahFasts,
                        monThuDates: prev.sunnahFasts.monThuDates.filter(
                          (x) => x !== d,
                        ),
                      },
                    }))
                  }
                  className="rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-xs tabular-nums text-ink hover:border-amberBright/60"
                >
                  {d} ×
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </CompanionChrome>
  );
}
