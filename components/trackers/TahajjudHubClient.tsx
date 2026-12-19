'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import tahajjudContent from '@/data/content/tahajjud-planner.json';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';
import { getTodayIST } from '@/lib/dates';
import {
  createDefaultCompanionState,
  loadCompanionState,
  saveCompanionState,
  type QirtasCompanionState,
} from '@/lib/progress-store';
import {
  CITY_PRESETS,
  calculateTahajjudTimes,
  formatNightTime,
  type TahajjudMethodId,
} from '@/lib/tahajjud-calc';

export function TahajjudHubClient() {
  const [state, setState] = useState<QirtasCompanionState>(() =>
    createDefaultCompanionState(),
  );
  const [hydrated, setHydrated] = useState(false);

  const [selectedDate, setSelectedDate] = useState('2026-12-19');
  const [latInput, setLatInput] = useState(String(CITY_PRESETS[0].latitude));
  const [lngInput, setLngInput] = useState(String(CITY_PRESETS[0].longitude));
  const [timeZone, setTimeZone] = useState(CITY_PRESETS[0].timeZone);
  const [customTimeZoneChosen, setCustomTimeZoneChosen] = useState(false);
  const [method, setMethod] = useState<TahajjudMethodId>(
    CITY_PRESETS[0].defaultMethod,
  );
  const [activePreset, setActivePreset] = useState<string>(CITY_PRESETS[0].id);

  function getBrowserTimeZone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    } catch {
      return 'Asia/Kolkata';
    }
  }

  useEffect(() => {
    setSelectedDate(getTodayIST());
    setState(loadCompanionState());
    setHydrated(true);
  }, []);

  function update(
    updater: (prev: QirtasCompanionState) => QirtasCompanionState,
  ) {
    setState((prev) => saveCompanionState(updater(prev)));
  }

  const calcResult = useMemo(() => {
    return calculateTahajjudTimes({
      latitude: Number(latInput),
      longitude: Number(lngInput),
      isoDate: selectedDate,
      method,
    });
  }, [latInput, lngInput, selectedDate, method]);

  const completedNights = state.tahajjudNights.filter((n) => n.done).length;

  return (
    <CompanionChrome active="tahajjud">
      {/* Midnight-amber header */}
      <section className="mt-6 rounded-[24px] border border-amberBright/25 bg-[linear-gradient(155deg,#11131A_0%,#1C1A26_55%,#2B1F16_100%)] p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full border border-amberBright/45 bg-black/40 px-3 py-1 text-xs font-medium text-gold">
              Separate Dedicated Hub
            </span>
            <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-5xl">
              {tahajjudContent.meta.title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              {tahajjudContent.meta.subtitle} — calm step-by-step guide,
              last-third calculator, makhsoos du&apos;a slots, and 30-night
              device tracker.
            </p>
          </div>
          <Link
            href="/posts?category=tahajjud_planner"
            className="inline-flex min-h-[48px] items-center rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk hover:bg-amberGlow"
          >
            Open Tahajjud PDF →
          </Link>
        </div>
      </section>

      {/* Last-Third Night Calculator */}
      <section
        aria-labelledby="calc-heading"
        className="glass-card mt-6 rounded-[22px] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="calc-heading"
              className="font-display text-2xl font-semibold text-ink"
            >
              Last-Third Night Calculator
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Client-side estimate via adhan — zero GPS prompts, zero location
              tracking.
            </p>
          </div>
        </div>

        {/* City presets */}
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="group"
          aria-label="City presets"
        >
          {CITY_PRESETS.map((city) => (
            <button
              key={city.id}
              type="button"
              aria-pressed={activePreset === city.id}
              onClick={() => {
                setActivePreset(city.id);
                setLatInput(String(city.latitude));
                setLngInput(String(city.longitude));
                setTimeZone(city.timeZone);
                setCustomTimeZoneChosen(false);
                setMethod(city.defaultMethod);
              }}
              className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition-colors ${
                activePreset === city.id
                  ? 'bg-amberBright text-amberInk'
                  : 'border border-white/15 bg-black/25 text-muted hover:text-ink'
              }`}
            >
              {city.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="tahajjud-date" className="block text-xs text-muted">
              Evening date (Maghrib)
            </label>
            <input
              id="tahajjud-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 text-xs text-ink [color-scheme:dark]"
            />
          </div>
          <div>
            <label htmlFor="tahajjud-lat" className="block text-xs text-muted">
              Latitude
            </label>
            <input
              id="tahajjud-lat"
              type="number"
              step="0.0001"
              value={latInput}
              onChange={(e) => {
                setActivePreset('');
                setLatInput(e.target.value);
                if (!customTimeZoneChosen) setTimeZone(getBrowserTimeZone());
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 text-xs tabular-nums text-ink"
            />
          </div>
          <div>
            <label htmlFor="tahajjud-lng" className="block text-xs text-muted">
              Longitude
            </label>
            <input
              id="tahajjud-lng"
              type="number"
              step="0.0001"
              value={lngInput}
              onChange={(e) => {
                setActivePreset('');
                setLngInput(e.target.value);
                if (!customTimeZoneChosen) setTimeZone(getBrowserTimeZone());
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 text-xs tabular-nums text-ink"
            />
          </div>
          <div>
            <label
              htmlFor="tahajjud-method"
              className="block text-xs text-muted"
            >
              Calculation method
            </label>
            <select
              id="tahajjud-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as TahajjudMethodId)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#1C1916] px-3 text-xs text-ink"
            >
              <option value="Karachi">Karachi (South Asia)</option>
              <option value="MuslimWorldLeague">Muslim World League</option>
              <option value="UmmAlQura">Umm Al-Qura (Makkah)</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label
              htmlFor="tahajjud-timezone"
              className="block text-xs text-muted"
            >
              Display timezone (auto-set from city preset)
            </label>
            <select
              id="tahajjud-timezone"
              value={timeZone}
              onChange={(e) => {
                setTimeZone(e.target.value);
                setCustomTimeZoneChosen(true);
              }}
              className="mt-1.5 min-h-[42px] w-full max-w-xs rounded-xl border border-white/15 bg-[#1C1916] px-3 text-xs text-ink"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              <option value="Asia/Riyadh">Asia/Riyadh (AST)</option>
              <option value="Asia/Karachi">Asia/Karachi (PKT)</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
              <option value="UTC">UTC</option>
              {![
                'Asia/Kolkata',
                'Asia/Dubai',
                'Asia/Riyadh',
                'Asia/Karachi',
                'Europe/London',
                'America/New_York',
                'UTC',
              ].includes(timeZone) ? (
                <option value={timeZone}>{timeZone}</option>
              ) : null}
            </select>
          </div>
        </div>

        {calcResult ? (
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-muted">
                Maghrib
              </p>
              <p
                data-testid="calc-maghrib"
                className="mt-1 text-lg font-semibold tabular-nums text-ink"
              >
                {formatNightTime(calcResult.maghrib, timeZone)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-muted">
                Midnight
              </p>
              <p
                data-testid="calc-midnight"
                className="mt-1 text-lg font-semibold tabular-nums text-ink"
              >
                {formatNightTime(calcResult.middleOfNight, timeZone)}
              </p>
            </div>
            <div className="rounded-2xl border border-amberBright/45 bg-amberBright/15 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-gold">
                Last Third Starts
              </p>
              <p
                data-testid="calc-last-third"
                className="mt-1 text-lg font-semibold tabular-nums text-ink"
              >
                {formatNightTime(calcResult.lastThirdStart, timeZone)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-muted">
                Next Fajr
              </p>
              <p
                data-testid="calc-fajr"
                className="mt-1 text-lg font-semibold tabular-nums text-ink"
              >
                {formatNightTime(calcResult.nextFajr, timeZone)}
              </p>
            </div>
          </div>
        ) : (
          <p role="alert" className="mt-4 text-xs text-amberBright">
            Please enter valid coordinates (lat −90..90, lng −180..180) and
            date.
          </p>
        )}

        <p className="mt-3 text-xs text-muted">
          Timings are astronomical estimates ({timeZone}) — always confirm
          actual prayer times and moon sighting with your local masjid.
        </p>
      </section>

      {/* Sunnat Tareeqa */}
      <section className="glass-card mt-6 rounded-[22px] p-5">
        <h2 className="font-display text-2xl font-semibold text-ink">
          Poora Sunnat Tareeqa
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {tahajjudContent.sunnatTareeqaSteps.map((step, idx) => (
            <div
              key={step.title}
              className="rounded-2xl border border-white/10 bg-black/25 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">
                  {idx + 1}. {step.title}
                </p>
                {!step.verified ? (
                  <span className="rounded-full border border-amberBright/50 bg-amberBright/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-gold">
                    Pending review
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-muted">{step.phase}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-ink/90">
                {step.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Makhsoos Tahajjud Du'as (pending review placeholders) */}
      <section className="glass-card mt-6 rounded-[22px] p-5">
        <h2 className="font-display text-2xl font-semibold text-ink">
          Rasool Allah ﷺ ki Makhsoos Tahajjud Du&apos;as
        </h2>
        <p className="mt-2 rounded-xl border border-amberBright/35 bg-amberBright/10 px-3.5 py-2.5 text-xs text-ink">
          {tahajjudContent.reviewNote}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {tahajjudContent.makhsoosDuas.map((d) => (
            <div
              key={d.title}
              className="rounded-2xl border border-white/10 bg-black/25 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">{d.title}</h3>
                {!d.verified ? (
                  <span className="rounded-full border border-amberBright/50 bg-amberBright/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-gold">
                    Pending review
                  </span>
                ) : null}
              </div>
              <p className="mt-2 rounded-lg border border-dashed border-white/15 bg-black/30 px-3 py-2 text-xs italic text-muted">
                {d.arabic}
              </p>
              <p className="mt-2 text-xs text-ink/90">{d.translation}</p>
              <p className="mt-1 text-[11px] text-muted">{d.reference}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 30-Night Tracker & Personal Du'a Notes */}
      <section className="glass-card mt-6 rounded-[22px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-ink">
            30-Night Tahajjud Tracker ({completedNights} / 30)
          </h2>
          <span className="text-xs text-muted">Saved locally on device</span>
        </div>

        {!hydrated ? (
          <p className="mt-3 text-xs text-muted">Loading tracker...</p>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
              {state.tahajjudNights.map((item, idx) => (
                <button
                  key={item.night}
                  type="button"
                  data-testid={`tahajjud-night-${item.night}`}
                  aria-pressed={item.done}
                  onClick={() =>
                    update((prev) => {
                      const nextNights = [...prev.tahajjudNights];
                      nextNights[idx] = { ...item, done: !item.done };
                      return { ...prev, tahajjudNights: nextNights };
                    })
                  }
                  className={`min-h-[48px] rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                    item.done
                      ? 'border-amberBright bg-amberBright text-amberInk'
                      : 'border-white/15 bg-black/25 text-ink hover:border-amberBright/60'
                  }`}
                >
                  N{item.night} {item.done ? '✓' : ''}
                </button>
              ))}
            </div>

            <div className="mt-5">
              <label
                htmlFor="tahajjud-dua-notes"
                className="block text-xs font-medium text-muted"
              >
                Night Reflection &amp; Answered-Du&apos;a Notes (private on
                device)
              </label>
              <textarea
                id="tahajjud-dua-notes"
                rows={4}
                value={state.tahajjudDuaNotes}
                onChange={(e) =>
                  update((prev) => ({
                    ...prev,
                    tahajjudDuaNotes: e.target.value,
                  }))
                }
                placeholder="Write private du'as, reflections, and moments Allah answered..."
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-sm text-ink"
              />
            </div>
          </>
        )}
      </section>
    </CompanionChrome>
  );
}
