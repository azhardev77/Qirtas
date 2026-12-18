type SpreadItem = {
  id: string;
  title: string;
  caption: string;
  layout: 'grid' | 'columns' | 'rings' | 'lines';
};

const SPREADS: SpreadItem[] = [
  {
    id: 'daily-salah',
    title: 'Daily Salah Anchor',
    caption: 'Five fard prayers, sunnah rows, and reflection prompt.',
    layout: 'grid',
  },
  {
    id: 'ramadan-30',
    title: 'Ramadan 30-Day Tracker',
    caption: 'Suhoor, fast, taraweeh, and nightly Laylatul Qadr log.',
    layout: 'rings',
  },
  {
    id: 'quran-khatam',
    title: 'Quran Khatam Map',
    caption: 'Visual 30-Juz tracker linked directly to weekly plans.',
    layout: 'grid',
  },
  {
    id: 'weekly-rhythm',
    title: 'Weekly Intention Spread',
    caption: '53-week overview tying worship goals to calm routines.',
    layout: 'columns',
  },
  {
    id: 'dhikr-habits',
    title: 'Morning & Evening Adhkar',
    caption: 'Checklists for post-Fajr and post-Asr remembrance.',
    layout: 'lines',
  },
  {
    id: 'dua-journal',
    title: 'Personal Dua Pages',
    caption: 'Organized prompts for dunya, akhirah, and family duas.',
    layout: 'lines',
  },
  {
    id: 'hijri-2026',
    title: '2026–2027 Hijri Calendar',
    caption: 'Monthly tabs hyperlinked for quick tablet navigation.',
    layout: 'columns',
  },
  {
    id: 'yearly-review',
    title: 'Yearly Reflection & Review',
    caption: 'End-of-year gratitude, lessons, and next-year niyyah.',
    layout: 'rings',
  },
];

function MiniSpreadPreview({ layout }: { layout: SpreadItem['layout'] }) {
  return (
    <div
      aria-hidden="true"
      className="flex h-24 w-full gap-2 rounded-xl border border-white/10 bg-[#181512] p-2.5"
    >
      <div className="flex-1 rounded-md border border-white/10 bg-white/[0.04] p-2">
        {layout === 'grid' && (
          <div className="grid h-full grid-cols-3 gap-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={`rounded-sm ${i < 2 ? 'bg-amberBright/40' : 'bg-white/10'}`}
              />
            ))}
          </div>
        )}
        {layout === 'columns' && (
          <div className="flex h-full gap-1">
            <div className="w-1/3 rounded-sm bg-amberBright/35" />
            <div className="flex-1 space-y-1">
              <div className="h-2 rounded-sm bg-white/15" />
              <div className="h-2 rounded-sm bg-white/10" />
              <div className="h-2 w-2/3 rounded-sm bg-statusTeal/30" />
            </div>
          </div>
        )}
        {layout === 'rings' && (
          <div className="flex h-full items-center justify-center">
            <div className="h-10 w-10 rounded-full border-4 border-statusTeal/50 border-t-amberBright" />
          </div>
        )}
        {layout === 'lines' && (
          <div className="flex h-full flex-col justify-between py-0.5">
            <div className="h-1.5 w-3/4 rounded-sm bg-amberBright/45" />
            <div className="h-1 rounded-sm bg-white/10" />
            <div className="h-1 rounded-sm bg-white/10" />
            <div className="h-1 w-5/6 rounded-sm bg-white/10" />
          </div>
        )}
      </div>
      <div className="flex-1 rounded-md border border-white/10 bg-white/[0.03] p-2">
        <div className="flex h-full flex-col justify-between">
          <div className="h-2 w-1/2 rounded-sm bg-white/20" />
          <div className="h-1 rounded-sm bg-white/10" />
          <div className="h-1 rounded-sm bg-white/10" />
          <div className="h-1 w-2/3 rounded-sm bg-statusTeal/35" />
        </div>
      </div>
    </div>
  );
}

export function SpreadShowcase() {
  return (
    <section
      id="spreads"
      aria-labelledby="spreads-heading"
      className="mt-10 scroll-mt-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="spreads-heading"
            className="font-display text-2xl font-semibold text-ink sm:text-3xl"
          >
            Inside the 105-Page Edition
          </h2>
          <p className="mt-1 text-sm text-muted">
            Eight core hyperlinked spreads designed for calm daily focus.
          </p>
        </div>
        <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-ink">
          2026–2027 + Undated
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SPREADS.map((spread) => (
          <article
            key={spread.id}
            className="glass-card rounded-[22px] p-3.5 transition-colors hover:border-amberBright/40"
          >
            <MiniSpreadPreview layout={spread.layout} />
            <h3 className="mt-3 text-sm font-semibold text-ink">
              {spread.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {spread.caption}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
