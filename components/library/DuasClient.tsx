'use client';

import { useMemo, useState } from 'react';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';
import {
  DUA_CATEGORIES,
  DUA_CATEGORY_LABELS,
  filterDuas,
  type DuaCategory,
  type DuaEntry,
} from '@/lib/duas-filter';

export function DuasClient({ duas }: { duas: DuaEntry[] }) {
  const [category, setCategory] = useState<'' | DuaCategory>('');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(
    () => filterDuas(duas, category, query),
    [duas, category, query],
  );

  async function handleCopy(dua: DuaEntry) {
    const text = `${dua.title}\n${dua.arabic}\n${dua.transliteration}\n${dua.meaning}\nSource: ${dua.source}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(dua.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === dua.id ? null : curr));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <CompanionChrome active="posts">
      <section className="mt-6">
        <h1 className="font-display text-3xl font-semibold text-ink sm:text-5xl">
          Du&apos;as &amp; Dhikr Library
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Filter by category or search title, tags, transliteration, and
          meaning. Unverified Arabic and source slots are honestly marked
          pending review by @Propheticechoes.
        </p>

        <div className="mt-5 space-y-3">
          <div>
            <label htmlFor="duas-search" className="sr-only">
              Search du&apos;as
            </label>
            <input
              id="duas-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search safar, iftar, hardship, exams, morning..."
              className="min-h-[48px] w-full max-w-xl rounded-full border border-white/15 bg-black/35 px-5 text-sm text-ink placeholder:text-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
            />
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Du'a categories"
          >
            <button
              type="button"
              aria-pressed={category === ''}
              onClick={() => setCategory('')}
              className={`min-h-[40px] rounded-full px-4 text-xs font-semibold ${
                category === ''
                  ? 'bg-amberBright text-amberInk'
                  : 'border border-white/15 bg-black/25 text-muted hover:text-ink'
              }`}
            >
              All ({duas.length})
            </button>
            {DUA_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
                className={`min-h-[40px] rounded-full px-4 text-xs font-semibold ${
                  category === cat
                    ? 'bg-amberBright text-amberInk'
                    : 'border border-white/15 bg-black/25 text-muted hover:text-ink'
                }`}
              >
                {DUA_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="glass-card mt-6 rounded-[22px] p-8 text-center">
          <p className="text-sm text-muted">
            No du&apos;as matched &ldquo;{query}&rdquo;.
          </p>
        </div>
      ) : (
        <section
          aria-label="Du'a results"
          className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          {filtered.map((dua) => (
            <article
              key={dua.id}
              data-testid={`dua-card-${dua.id}`}
              className="glass-card flex flex-col justify-between rounded-[22px] p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 text-[11px] font-medium text-ink">
                    {DUA_CATEGORY_LABELS[dua.category]}
                  </span>
                  {dua.verified ? (
                    <span className="rounded-full border border-statusMint/40 bg-statusMint/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-statusMint">
                      Verified
                    </span>
                  ) : (
                    <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-gold">
                      Pending review
                    </span>
                  )}
                </div>

                <h2 className="mt-3 font-display text-2xl font-semibold text-ink">
                  {dua.title}
                </h2>
                <p className="mt-2 rounded-xl border border-dashed border-white/15 bg-black/30 px-3 py-2.5 text-xs italic text-muted">
                  {dua.arabic}
                </p>
                {dua.transliteration ? (
                  <p className="mt-2 text-xs text-muted">
                    {dua.transliteration}
                  </p>
                ) : null}
                <p className="mt-2 text-sm leading-relaxed text-ink/90">
                  {dua.meaning}
                </p>
                <p className="mt-2 text-[11px] text-muted">
                  Source: {dua.source}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {dua.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-muted"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(dua)}
                  className="inline-flex min-h-[38px] items-center rounded-full border border-white/20 bg-black/30 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
                >
                  {copiedId === dua.id ? 'Copied ✓' : 'Copy'}
                </button>
              </div>
            </article>
          ))}
        </section>
      )}
    </CompanionChrome>
  );
}
