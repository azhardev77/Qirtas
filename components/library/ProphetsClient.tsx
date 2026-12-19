'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';

type ProphetStory = {
  id: string;
  order: number;
  name: string;
  theme: string;
  summary: string;
  storySlot: string;
  citation: string;
  verified: boolean;
};

export function ProphetsClient({ stories }: { stories: ProphetStory[] }) {
  const [selectedId, setSelectedId] = useState<string>(stories[0]?.id ?? '');
  const selected = stories.find((s) => s.id === selectedId) ?? stories[0];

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
          Prophets&apos; Stories Index
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Short-story structure cards and a calm reader panel. Narratives and
          primary citations stay marked pending review by @Propheticechoes.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div
            role="listbox"
            aria-label="Prophets stories list"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1"
          >
            {stories.map((story) => {
              const active = selected?.id === story.id;
              return (
                <button
                  key={story.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => setSelectedId(story.id)}
                  className={`flex min-h-[76px] w-full flex-col items-start rounded-[20px] border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright ${
                    active
                      ? 'border-amberBright bg-amberBright/15'
                      : 'border-white/15 bg-black/25 hover:border-amberBright/50'
                  }`}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-xl font-semibold text-ink">
                      {story.name}
                    </span>
                    {!story.verified ? (
                      <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-gold">
                        Pending review
                      </span>
                    ) : null}
                  </div>
                  <span className="mt-1 text-xs font-medium text-gold">
                    {story.theme}
                  </span>
                </button>
              );
            })}
          </div>

          {selected ? (
            <article
              aria-live="polite"
              className="glass-card rounded-[24px] p-5 sm:p-6 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-gold">
                  {selected.theme}
                </span>
                {!selected.verified ? (
                  <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-3 py-0.5 text-[10px] font-semibold uppercase text-gold">
                    Pending review
                  </span>
                ) : null}
              </div>
              <h2 className="mt-2 font-display text-3xl font-semibold text-ink">
                {selected.name}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink/90">
                {selected.summary}
              </p>
              <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-black/30 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Story Slot
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink/90">
                  {selected.storySlot}
                </p>
              </div>
              <p className="mt-4 text-xs text-muted">{selected.citation}</p>
            </article>
          ) : null}
        </div>
      </section>
    </CompanionChrome>
  );
}
