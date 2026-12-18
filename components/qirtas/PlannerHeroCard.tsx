import { GeometricStarIcon } from './icons';

export function PlannerHeroCard() {
  return (
    <div className="relative pt-5">
      {/* Two offset translucent backs */}
      <div
        aria-hidden="true"
        className="absolute inset-x-6 top-0 h-full rounded-[22px] border border-white/10 bg-white/[0.06]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-3 top-2.5 h-full rounded-[22px] border border-white/15 bg-white/[0.09]"
      />

      {/* Glowing amber front planner card */}
      <div className="planner-gradient relative overflow-hidden rounded-[22px] border border-white/25 p-5 shadow-[0_20px_48px_rgba(234,88,12,0.28)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15 blur-2xl"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amberInk/85 text-gold">
            <GeometricStarIcon className="h-5 w-5" />
          </div>
          <span className="rounded-full bg-amberInk/85 px-3 py-1 text-xs font-semibold text-ink">
            Free • 105 Pages
          </span>
        </div>

        <div className="relative mt-8">
          <p className="inline-block rounded-lg bg-amberInk/80 px-2.5 py-1 text-xs font-medium text-ink">
            Edition: 2026–2027
          </p>
          <p className="mt-3 inline-block rounded-lg bg-amberInk/85 px-2.5 py-1 font-display text-2xl font-semibold leading-tight text-ink">
            Daily &amp; Ramadan Planner
          </p>
          <p className="mt-1 inline-block rounded-md bg-amberInk/80 px-2 py-0.5 text-xs font-medium text-ink">
            Dated + Undated Hyperlinked PDF
          </p>
        </div>
      </div>
    </div>
  );
}
