'use client';

import type { QirtasProgress } from '@/lib/progress-store';
import { PlusIcon } from './icons';

type GoalsBentoProps = {
  progress: QirtasProgress;
  onOpenLogModal: () => void;
};

export function GoalsBento({ progress, onOpenLogModal }: GoalsBentoProps) {
  const salahPct = Math.round((progress.salahToday / 5) * 100);
  const quranPct = Math.round((progress.juzCompleted / 30) * 100);

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - quranPct / 100);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {/* My Goals */}
      <section
        aria-labelledby="my-goals-heading"
        className="glass-card flex flex-col justify-between rounded-[22px] p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="my-goals-heading"
              className="font-body text-base font-semibold text-ink"
            >
              My Goals
            </h2>
            <p className="text-xs text-muted">Daily Salah &amp; Quran pace</p>
          </div>
          <button
            type="button"
            onClick={onOpenLogModal}
            aria-label="Log worship progress"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amberBright text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
          >
            <PlusIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted">
                <span
                  className="h-2 w-2 rounded-full bg-amberBright"
                  aria-hidden="true"
                />
                Daily Salah
              </span>
              <span
                data-testid="salah-percent"
                className="font-semibold tabular-nums text-ink"
              >
                {salahPct}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-amberBright transition-all duration-300"
                style={{ width: `${salahPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted">
                <span
                  className="h-2 w-2 rounded-full bg-statusTeal"
                  aria-hidden="true"
                />
                Quran 30-Juz
              </span>
              <span
                data-testid="quran-percent"
                className="font-semibold tabular-nums text-ink"
              >
                {quranPct}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-statusTeal transition-all duration-300"
                style={{ width: `${quranPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Ramadan Target Donut */}
      <section
        aria-labelledby="ramadan-target-heading"
        className="glass-card flex flex-col justify-between rounded-[22px] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="ramadan-target-heading"
            className="font-body text-base font-semibold text-ink"
          >
            Ramadan Target
          </h2>
          <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-xs font-medium tabular-nums text-ink">
            30 Juz
          </span>
        </div>

        <div className="mt-3 flex items-center gap-4">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 100 100"
              className="h-24 w-24 -rotate-90"
              role="img"
              aria-label={`Ramadan Quran progress ring: ${progress.juzCompleted} of 30 Juz`}
            >
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="9"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="#5EEAD4"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-300"
              />
            </svg>
            <span
              data-testid="donut-juz-count"
              className="absolute text-sm font-semibold tabular-nums text-ink"
            >
              {progress.juzCompleted}/30
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">Completed on this device</p>
            <p
              data-testid="donut-percent"
              className="mt-1 text-2xl font-semibold tabular-nums text-ink"
            >
              {quranPct}%
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-statusMint transition-all duration-300"
                style={{ width: `${quranPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
