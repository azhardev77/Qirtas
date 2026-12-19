'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';

type NameItem = {
  number: number;
  arabic: string;
  transliteration: string;
  meaning: string;
  fazilat: string;
  verified: boolean;
};

export function Names99Client({
  names,
  dailyName,
}: {
  names: NameItem[];
  dailyName: NameItem;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<NameItem>(dailyName);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return names;
    return names.filter(
      (n) =>
        String(n.number) === q ||
        n.transliteration.toLowerCase().includes(q) ||
        n.meaning.toLowerCase().includes(q) ||
        n.arabic.toLowerCase().includes(q),
    );
  }, [names, query]);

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
          99 Names of Allah Index
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          99 structured index slots ready for verified Arabic calligraphy,
          transliteration, Urdu/Hinglish maani, and fazilat review by
          @Propheticechoes.
        </p>

        {/* Daily highlight + active detail panel */}
        <div className="glass-card mt-5 grid grid-cols-1 gap-4 rounded-[22px] p-5 md:grid-cols-12">
          <div className="md:col-span-5">
            <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-3 py-0.5 text-[10px] font-semibold uppercase text-gold">
              Selected Slot #{selected.number}
            </span>
            <p className="mt-3 rounded-xl border border-dashed border-white/15 bg-black/30 px-3 py-2 text-xs italic text-muted">
              {selected.arabic}
            </p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-ink">
              {selected.transliteration}
            </h2>
          </div>
          <div className="space-y-2 md:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Maani (Meaning)
            </p>
            <p className="text-sm text-ink/90">{selected.meaning}</p>
            <p className="pt-2 text-xs font-semibold uppercase tracking-wider text-muted">
              Fazilat / Reflection
            </p>
            <p className="text-sm text-ink/90">{selected.fazilat}</p>
          </div>
        </div>

        <div className="mt-5">
          <label htmlFor="names-search" className="sr-only">
            Search 99 names index
          </label>
          <input
            id="names-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by number (1–99) or keyword..."
            className="min-h-[46px] w-full max-w-md rounded-full border border-white/15 bg-black/35 px-5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
          />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-9 lg:grid-cols-11">
          {filtered.map((item) => {
            const active = selected.number === item.number;
            return (
              <button
                key={item.number}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(item)}
                className={`min-h-[48px] rounded-xl border px-2 text-xs font-semibold tabular-nums transition-colors ${
                  active
                    ? 'border-amberBright bg-amberBright text-amberInk'
                    : 'border-white/15 bg-black/25 text-ink hover:border-amberBright/60'
                }`}
              >
                {item.number}
              </button>
            );
          })}
        </div>
      </section>
    </CompanionChrome>
  );
}
