'use client';

import { useMemo, useState } from 'react';
import type { DayEntry } from '@/lib/progress-store';

type FilterMode = 'all' | 'salah' | 'quran';

type RhythmChartProps = {
  week: DayEntry[];
};

const WIDTH = 560;
const HEIGHT = 210;
const PAD_X = 28;
const PAD_Y = 20;

function toPoints(
  values: number[],
  maxVal: number,
): Array<{ x: number; y: number; value: number }> {
  const usableW = WIDTH - PAD_X * 2;
  const usableH = HEIGHT - PAD_Y * 2;
  return values.map((value, idx) => ({
    x: PAD_X + (idx / Math.max(1, values.length - 1)) * usableW,
    y: PAD_Y + (1 - Math.min(1, value / maxVal)) * usableH,
    value,
  }));
}

function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

export function RhythmChart({ week }: RhythmChartProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [activeIdx, setActiveIdx] = useState<number>(4);

  const salahPoints = useMemo(
    () =>
      toPoints(
        week.map((d) => d.salah),
        5,
      ),
    [week],
  );
  const quranPoints = useMemo(
    () =>
      toPoints(
        week.map((d) => d.quranPages),
        20,
      ),
    [week],
  );

  const splitIdx = 4; // Solid history Mon–Fri, dashed upcoming Fri–Sun
  const activeDay = week[activeIdx] ?? week[0];

  return (
    <section
      id="rhythm"
      aria-labelledby="rhythm-heading"
      className="glass-card rounded-[22px] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="rhythm-heading"
            className="font-body text-base font-semibold text-ink sm:text-lg"
          >
            Worship Rhythm
          </h2>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted">
            <span
              className="inline-block h-2 w-2 rounded-full bg-statusTeal"
              aria-hidden="true"
            />
            Your device tracker (local)
          </p>
        </div>

        <label className="sr-only" htmlFor="rhythm-filter">
          Filter worship metric
        </label>
        <select
          id="rhythm-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value as FilterMode)}
          className="min-h-[40px] rounded-full border border-white/15 bg-[#201C19] px-4 text-xs font-medium text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
        >
          <option value="all">All</option>
          <option value="salah">Salah</option>
          <option value="quran">Quran</option>
        </select>
      </div>

      {/* Live readout / accessible tooltip */}
      {activeDay ? (
        <div
          className="mt-3 flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-black/20 px-3.5 py-2 text-xs"
          aria-live="polite"
        >
          <span className="font-semibold text-ink">{activeDay.day}</span>
          {(filter === 'all' || filter === 'salah') && (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <span
                className="h-2 w-2 rounded-full bg-amberBright"
                aria-hidden="true"
              />
              Salah:{' '}
              <strong className="tabular-nums text-ink">
                {activeDay.salah}/5
              </strong>
            </span>
          )}
          {(filter === 'all' || filter === 'quran') && (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <span
                className="h-2 w-2 rounded-full bg-statusTeal"
                aria-hidden="true"
              />
              Quran:{' '}
              <strong className="tabular-nums text-ink">
                {activeDay.quranPages} pages
              </strong>
            </span>
          )}
        </div>
      ) : null}

      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full"
          role="img"
          aria-label="Weekly Salah and Quran rhythm line chart"
        >
          {[0.25, 0.5, 0.75, 1].map((t) => {
            const y = PAD_Y + (1 - t) * (HEIGHT - PAD_Y * 2);
            return (
              <line
                key={t}
                x1={PAD_X}
                x2={WIDTH - PAD_X}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
            );
          })}

          {(filter === 'all' || filter === 'salah') && (
            <>
              <path
                d={smoothPath(salahPoints.slice(0, splitIdx + 1))}
                fill="none"
                stroke="#FF8A3D"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d={smoothPath(salahPoints.slice(splitIdx))}
                fill="none"
                stroke="#FF8A3D"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                strokeLinecap="round"
                opacity="0.75"
              />
              {salahPoints.map((pt, idx) => (
                <circle
                  key={`s-${week[idx].day}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={activeIdx === idx ? 5.5 : 3.5}
                  fill={activeIdx === idx ? '#FF8A3D' : '#14100C'}
                  stroke="#FF8A3D"
                  strokeWidth="2"
                />
              ))}
            </>
          )}

          {(filter === 'all' || filter === 'quran') && (
            <>
              <path
                d={smoothPath(quranPoints.slice(0, splitIdx + 1))}
                fill="none"
                stroke="#5EEAD4"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d={smoothPath(quranPoints.slice(splitIdx))}
                fill="none"
                stroke="#5EEAD4"
                strokeWidth="2"
                strokeDasharray="6 6"
                strokeLinecap="round"
                opacity="0.75"
              />
              {quranPoints.map((pt, idx) => (
                <circle
                  key={`q-${week[idx].day}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={activeIdx === idx ? 5 : 3}
                  fill={activeIdx === idx ? '#5EEAD4' : '#14100C'}
                  stroke="#5EEAD4"
                  strokeWidth="2"
                />
              ))}
            </>
          )}
        </svg>

        <div className="mt-1 grid grid-cols-7 gap-1">
          {week.map((entry, idx) => (
            <button
              key={entry.day}
              type="button"
              onMouseEnter={() => setActiveIdx(idx)}
              onFocus={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx(idx)}
              className={`min-h-[36px] rounded-lg text-center text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amberBright ${
                activeIdx === idx
                  ? 'bg-white/10 text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {entry.day}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
