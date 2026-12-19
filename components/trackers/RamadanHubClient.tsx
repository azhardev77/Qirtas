'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getTodayIST } from '@/lib/dates';
import {
  createDefaultCompanionState,
  createEmptySalahChecklist,
  loadCompanionState,
  saveCompanionState,
  type HifzStatus,
  type QirtasCompanionState,
  type SalahChecklist,
} from '@/lib/progress-store';
import { CompanionChrome } from './CompanionChrome';

type LessonProp = {
  day: number;
  title: string;
  theme: string;
  reflectionPrompt: string;
  actionItem: string;
  citationNote: string;
  verified: boolean;
};

type SunnahProp = {
  day: number;
  title: string;
  note: string;
  verified: boolean;
};

type TabKey =
  | 'salah'
  | 'quran'
  | 'hifz'
  | 'lessons'
  | 'sunnah'
  | 'last10'
  | 'meals'
  | 'sadaqah'
  | 'routine'
  | 'eid';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'salah', label: 'Prayer' },
  { key: 'quran', label: '30-Juz' },
  { key: 'hifz', label: 'Hifz' },
  { key: 'lessons', label: '30 Lessons' },
  { key: 'sunnah', label: '30 Sunnah' },
  { key: 'last10', label: 'Last 10' },
  { key: 'meals', label: 'Suhoor/Iftar' },
  { key: 'sadaqah', label: 'Sadaqah' },
  { key: 'routine', label: 'Study/Work' },
  { key: 'eid', label: 'Eid' },
];

const PRAYER_FIELDS: Array<{ key: keyof SalahChecklist; label: string }> = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'dhuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
  { key: 'taraweeh', label: 'Taraweeh' },
];

export function RamadanHubClient({
  lessons,
  sunnah,
}: {
  lessons: LessonProp[];
  sunnah: SunnahProp[];
}) {
  const [tab, setTab] = useState<TabKey>('salah');
  const [todayDate, setTodayDate] = useState('2026-12-19');
  const [state, setState] = useState<QirtasCompanionState>(() =>
    createDefaultCompanionState(),
  );
  const [hydrated, setHydrated] = useState(false);

  const [newSurahName, setNewSurahName] = useState('');
  const [newSurahAyahs, setNewSurahAyahs] = useState('1–5');
  const [newSadaqah, setNewSadaqah] = useState('');
  const [newHabit, setNewHabit] = useState('');

  useEffect(() => {
    setTodayDate(getTodayIST());
    setState(loadCompanionState());
    setHydrated(true);
  }, []);

  function update(
    updater: (prev: QirtasCompanionState) => QirtasCompanionState,
  ) {
    setState((prev) => {
      const next = saveCompanionState(updater(prev));
      return next;
    });
  }

  const todaySalah = state.salahDaily[todayDate] ?? createEmptySalahChecklist();
  const todayMeals = state.suhoorIftar[todayDate] ?? {
    suhoor: '',
    iftar: '',
    waterCups: 0,
    prepDone: false,
  };
  const juzDoneCount = state.quranJuz.completed.filter(Boolean).length;

  return (
    <CompanionChrome active="ramadan">
      <section className="mt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-ink sm:text-5xl">
              Ramadan Companion Tracker
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Track daily prayers, 30-Juz pace, short surah Hifz, Last 10
              nights, meals, charity, study/work balance, and Eid prep. Saved
              privately on this device only.
            </p>
          </div>
          <Link
            href="/posts?category=ramadan_planner"
            className="inline-flex min-h-[48px] items-center rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk hover:bg-amberGlow"
          >
            Open Ramadan PDF →
          </Link>
        </div>

        {/* Helpful subpage links */}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/ramadan/rescue"
            className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 bg-black/25 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
          >
            Rescue Page (Reset)
          </Link>
          <Link
            href="/ramadan/sisters"
            className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 bg-black/25 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
          >
            Behnon ke liye Page
          </Link>
          <Link
            href="/journal"
            className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 bg-black/25 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
          >
            Shukr &amp; Tawbah Journal
          </Link>
          <Link
            href="/tahajjud"
            className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 bg-black/25 px-4 text-xs font-medium text-muted hover:text-ink"
          >
            Separate Tahajjud Hub →
          </Link>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Ramadan tracker sections"
          className="mt-6 flex flex-wrap gap-2"
        >
          {TABS.map((item) => {
            const selected = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(item.key)}
                className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-amberBright text-amberInk'
                    : 'border border-white/15 bg-black/25 text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {!hydrated ? (
        <p className="mt-6 text-sm text-muted">Loading device tracker...</p>
      ) : (
        <section className="glass-card mt-5 rounded-[22px] p-5">
          {tab === 'salah' ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Prayer Checklist (5 Fard + Taraweeh)
                </h2>
                <input
                  type="date"
                  aria-label="Select prayer date"
                  value={todayDate}
                  onChange={(e) => {
                    if (e.target.value) setTodayDate(e.target.value);
                  }}
                  className="min-h-[42px] rounded-full border border-white/15 bg-black/35 px-3 text-xs text-ink [color-scheme:dark]"
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {PRAYER_FIELDS.map(({ key, label }) => {
                  const checked = todaySalah[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={`salah-toggle-${key}`}
                      aria-pressed={checked}
                      onClick={() =>
                        update((prev) => ({
                          ...prev,
                          salahDaily: {
                            ...prev.salahDaily,
                            [todayDate]: {
                              ...(prev.salahDaily[todayDate] ??
                                createEmptySalahChecklist()),
                              [key]: !checked,
                            },
                          },
                        }))
                      }
                      className={`flex min-h-[52px] items-center justify-between rounded-2xl border px-4 text-sm font-medium transition-colors ${
                        checked
                          ? 'border-amberBright bg-amberBright text-amberInk'
                          : 'border-white/15 bg-black/25 text-ink hover:border-amberBright/60'
                      }`}
                    >
                      <span>{label}</span>
                      <span aria-hidden="true">{checked ? '✓' : '○'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {tab === 'quran' ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Qur&apos;an 30-Juz Tracker ({juzDoneCount} / 30)
                </h2>
                <input
                  type="text"
                  aria-label="Qur'an reading goal"
                  value={state.quranJuz.goalLabel}
                  onChange={(e) =>
                    update((prev) => ({
                      ...prev,
                      quranJuz: { ...prev.quranJuz, goalLabel: e.target.value },
                    }))
                  }
                  className="min-h-[42px] rounded-full border border-white/15 bg-black/35 px-4 text-xs text-ink"
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                {state.quranJuz.completed.map((done, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={done}
                    onClick={() =>
                      update((prev) => {
                        const nextArr = [...prev.quranJuz.completed];
                        nextArr[idx] = !nextArr[idx];
                        return {
                          ...prev,
                          quranJuz: { ...prev.quranJuz, completed: nextArr },
                        };
                      })
                    }
                    className={`min-h-[50px] rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                      done
                        ? 'border-statusTeal bg-statusTeal text-amberInk'
                        : 'border-white/15 bg-black/25 text-ink hover:border-statusTeal/60'
                    }`}
                  >
                    Juz {idx + 1} {done ? '✓' : ''}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {tab === 'hifz' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                Short Surah Hifz &amp; Revision Planner
              </h2>
              <div className="mt-4 space-y-3">
                {state.hifzShortSurahs.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/10 bg-black/25 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted">
                          Ayah range: {item.ayahRange}
                        </p>
                      </div>
                      <select
                        aria-label={`Hifz status for ${item.name}`}
                        value={item.status}
                        onChange={(e) =>
                          update((prev) => ({
                            ...prev,
                            hifzShortSurahs: prev.hifzShortSurahs.map((s) =>
                              s.id === item.id
                                ? { ...s, status: e.target.value as HifzStatus }
                                : s,
                            ),
                          }))
                        }
                        className="min-h-[40px] rounded-full border border-white/15 bg-[#1C1916] px-3 text-xs text-ink"
                      >
                        <option value="not_started">Not started</option>
                        <option value="memorizing">Memorizing</option>
                        <option value="revising">Revising</option>
                        <option value="mastered">Mastered</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      aria-label={`Revision notes for ${item.name}`}
                      value={item.notes}
                      onChange={(e) =>
                        update((prev) => ({
                          ...prev,
                          hifzShortSurahs: prev.hifzShortSurahs.map((s) =>
                            s.id === item.id
                              ? { ...s, notes: e.target.value }
                              : s,
                          ),
                        }))
                      }
                      placeholder="Revision notes..."
                      className="mt-2 min-h-[40px] w-full rounded-xl border border-white/10 bg-black/30 px-3 text-xs text-ink"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newSurahName}
                  onChange={(e) => setNewSurahName(e.target.value)}
                  placeholder="Add surah name..."
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-black/35 px-3 text-xs text-ink"
                />
                <input
                  type="text"
                  value={newSurahAyahs}
                  onChange={(e) => setNewSurahAyahs(e.target.value)}
                  placeholder="Ayahs (e.g. 1–7)"
                  className="min-h-[44px] w-32 rounded-xl border border-white/15 bg-black/35 px-3 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSurahName.trim()) return;
                    update((prev) => ({
                      ...prev,
                      hifzShortSurahs: [
                        ...prev.hifzShortSurahs,
                        {
                          id: `custom-${Date.now()}`,
                          name: newSurahName.trim(),
                          ayahRange: newSurahAyahs.trim() || '1–3',
                          status: 'memorizing',
                          notes: '',
                        },
                      ],
                    }));
                    setNewSurahName('');
                  }}
                  className="min-h-[44px] rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk"
                >
                  Add Surah
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'lessons' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                30 Din ke Lessons ({state.lessonsDone.length} / 30)
              </h2>
              <p className="mt-1 text-xs text-muted">
                Daily reflection &amp; action slots — religious citations are
                marked pending review by @Propheticechoes.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {lessons.map((item) => {
                  const done = state.lessonsDone.includes(item.day);
                  return (
                    <div
                      key={item.day}
                      className={`rounded-2xl border p-3.5 ${
                        done
                          ? 'border-statusMint/50 bg-statusMint/10'
                          : 'border-white/10 bg-black/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-gold">
                            Day {item.day} • {item.theme}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-ink">
                            {item.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-pressed={done}
                          onClick={() =>
                            update((prev) => ({
                              ...prev,
                              lessonsDone: done
                                ? prev.lessonsDone.filter((d) => d !== item.day)
                                : [...prev.lessonsDone, item.day],
                            }))
                          }
                          className={`min-h-[38px] shrink-0 rounded-full px-3 text-[11px] font-semibold ${
                            done
                              ? 'bg-statusMint text-amberInk'
                              : 'border border-white/15 text-ink'
                          }`}
                        >
                          {done ? 'Done ✓' : 'Mark Read'}
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-muted">
                        {item.reflectionPrompt}
                      </p>
                      <p className="mt-1 text-xs text-ink/90">
                        Action: {item.actionItem}
                      </p>
                      {!item.verified ? (
                        <p className="mt-1.5 text-[10px] uppercase tracking-wider text-gold">
                          {item.citationNote}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {tab === 'sunnah' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                30 Days • 30 Sunnah Tracker ({state.sunnah30Done.length} / 30)
              </h2>
              <p className="mt-1 text-xs text-muted">
                Tap each daily habit as you practice it. Narration wording
                marked pending review by @Propheticechoes.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {sunnah.map((item) => {
                  const done = state.sunnah30Done.includes(item.day);
                  return (
                    <button
                      key={item.day}
                      type="button"
                      aria-pressed={done}
                      onClick={() =>
                        update((prev) => ({
                          ...prev,
                          sunnah30Done: done
                            ? prev.sunnah30Done.filter((d) => d !== item.day)
                            : [...prev.sunnah30Done, item.day],
                        }))
                      }
                      className={`flex min-h-[56px] items-start justify-between gap-2 rounded-2xl border p-3 text-left text-xs transition-colors ${
                        done
                          ? 'border-amberBright bg-amberBright text-amberInk'
                          : 'border-white/15 bg-black/25 text-ink hover:border-amberBright/60'
                      }`}
                    >
                      <span>
                        <strong>{item.day}.</strong> {item.title}
                      </span>
                      <span aria-hidden="true" className="shrink-0">
                        {done ? '✓' : '○'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {tab === 'last10' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                Last 10 Nights &amp; Laylat al-Qadr
              </h2>
              <textarea
                rows={2}
                aria-label="Laylat al-Qadr focus plan"
                value={state.last10Nights.plan}
                onChange={(e) =>
                  update((prev) => ({
                    ...prev,
                    last10Nights: {
                      ...prev.last10Nights,
                      plan: e.target.value,
                    },
                  }))
                }
                placeholder="Write your core du'as and quiet worship plan for nights 21–30..."
                className="mt-3 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-xs text-ink"
              />
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {state.last10Nights.nights.map((n, idx) => (
                  <div
                    key={n.night}
                    className="rounded-2xl border border-white/10 bg-black/25 p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-ink">
                      <span>
                        Night {n.night}{' '}
                        {n.night % 2 === 1 ? (
                          <span className="text-gold">★ Odd</span>
                        ) : null}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(['quran', 'dua', 'charity', 'tahajjud'] as const).map(
                        (k) => (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={n[k]}
                            onClick={() =>
                              update((prev) => {
                                const nights = [...prev.last10Nights.nights];
                                nights[idx] = { ...n, [k]: !n[k] };
                                return {
                                  ...prev,
                                  last10Nights: {
                                    ...prev.last10Nights,
                                    nights,
                                  },
                                };
                              })
                            }
                            className={`min-h-[36px] rounded-full px-3 text-[11px] font-medium capitalize ${
                              n[k]
                                ? 'bg-amberBright text-amberInk'
                                : 'border border-white/15 text-muted'
                            }`}
                          >
                            {k}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {tab === 'meals' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Suhoor &amp; Iftar Plan ({todayDate})
                </h2>
                <button
                  type="button"
                  aria-pressed={todayMeals.prepDone}
                  onClick={() =>
                    update((prev) => ({
                      ...prev,
                      suhoorIftar: {
                        ...prev.suhoorIftar,
                        [todayDate]: {
                          ...todayMeals,
                          prepDone: !todayMeals.prepDone,
                        },
                      },
                    }))
                  }
                  className={`min-h-[42px] rounded-full px-4 text-xs font-semibold ${
                    todayMeals.prepDone
                      ? 'bg-statusMint text-amberInk'
                      : 'border border-white/15 text-ink'
                  }`}
                >
                  {todayMeals.prepDone ? 'Prep Done ✓' : 'Mark Prep Done'}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="suhoor-plan"
                    className="block text-xs text-muted"
                  >
                    Suhoor plan
                  </label>
                  <textarea
                    id="suhoor-plan"
                    rows={3}
                    value={todayMeals.suhoor}
                    onChange={(e) =>
                      update((prev) => ({
                        ...prev,
                        suhoorIftar: {
                          ...prev.suhoorIftar,
                          [todayDate]: {
                            ...todayMeals,
                            suhoor: e.target.value,
                          },
                        },
                      }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-xs text-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="iftar-plan"
                    className="block text-xs text-muted"
                  >
                    Iftar plan
                  </label>
                  <textarea
                    id="iftar-plan"
                    rows={3}
                    value={todayMeals.iftar}
                    onChange={(e) =>
                      update((prev) => ({
                        ...prev,
                        suhoorIftar: {
                          ...prev.suhoorIftar,
                          [todayDate]: {
                            ...todayMeals,
                            iftar: e.target.value,
                          },
                        },
                      }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-xs text-ink"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-muted">
                  Water cups ({todayMeals.waterCups} / 12):
                </span>
                <button
                  type="button"
                  onClick={() =>
                    update((prev) => ({
                      ...prev,
                      suhoorIftar: {
                        ...prev.suhoorIftar,
                        [todayDate]: {
                          ...todayMeals,
                          waterCups: Math.max(0, todayMeals.waterCups - 1),
                        },
                      },
                    }))
                  }
                  className="min-h-[40px] min-w-[40px] rounded-full border border-white/15 text-sm text-ink"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update((prev) => ({
                      ...prev,
                      suhoorIftar: {
                        ...prev.suhoorIftar,
                        [todayDate]: {
                          ...todayMeals,
                          waterCups: Math.min(12, todayMeals.waterCups + 1),
                        },
                      },
                    }))
                  }
                  className="min-h-[40px] min-w-[40px] rounded-full bg-amberBright text-sm font-bold text-amberInk"
                >
                  +
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'sadaqah' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                Giving &amp; Sadaqah Tracker
              </h2>
              <p className="mt-1 text-xs text-muted">
                Stored privately on this device only — never uploaded.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newSadaqah}
                  onChange={(e) => setNewSadaqah(e.target.value)}
                  placeholder="Small act of charity or kindness..."
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-black/35 px-3 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSadaqah.trim()) return;
                    update((prev) => ({
                      ...prev,
                      sadaqah: [
                        {
                          id: `sdq-${Date.now()}`,
                          date: todayDate,
                          description: newSadaqah.trim(),
                          category: 'kindness',
                        },
                        ...prev.sadaqah,
                      ],
                    }));
                    setNewSadaqah('');
                  }}
                  className="min-h-[44px] rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk"
                >
                  Add Entry
                </button>
              </div>
              <ul className="mt-4 space-y-2">
                {state.sadaqah.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs text-ink"
                  >
                    <span>
                      <strong className="text-muted">{entry.date}:</strong>{' '}
                      {entry.description}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        update((prev) => ({
                          ...prev,
                          sadaqah: prev.sadaqah.filter(
                            (x) => x.id !== entry.id,
                          ),
                        }))
                      }
                      className="text-muted hover:text-amberBright"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {tab === 'routine' ? (
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                Study / Work Day Balance
              </h2>
              <div className="mt-4 space-y-2.5">
                {state.workStudy.map((blk) => (
                  <div
                    key={blk.id}
                    className="grid grid-cols-1 gap-2 rounded-2xl border border-white/10 bg-black/25 p-3 sm:grid-cols-3"
                  >
                    <input
                      type="text"
                      aria-label={`Time slot ${blk.slot}`}
                      value={blk.slot}
                      onChange={(e) =>
                        update((prev) => ({
                          ...prev,
                          workStudy: prev.workStudy.map((w) =>
                            w.id === blk.id
                              ? { ...w, slot: e.target.value }
                              : w,
                          ),
                        }))
                      }
                      className="min-h-[42px] rounded-xl border border-white/10 bg-black/30 px-3 text-xs font-semibold text-ink"
                    />
                    <input
                      type="text"
                      aria-label={`Focus for ${blk.slot}`}
                      value={blk.focus}
                      onChange={(e) =>
                        update((prev) => ({
                          ...prev,
                          workStudy: prev.workStudy.map((w) =>
                            w.id === blk.id
                              ? { ...w, focus: e.target.value }
                              : w,
                          ),
                        }))
                      }
                      className="min-h-[42px] rounded-xl border border-white/10 bg-black/30 px-3 text-xs text-ink sm:col-span-2"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {tab === 'eid' ? (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Eid Prep &amp; Post-Ramadan Routine
                </h2>
                <div className="mt-3 space-y-2">
                  {state.eidPrep.checklist.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.done}
                      onClick={() =>
                        update((prev) => ({
                          ...prev,
                          eidPrep: {
                            ...prev.eidPrep,
                            checklist: prev.eidPrep.checklist.map((c) =>
                              c.id === item.id ? { ...c, done: !c.done } : c,
                            ),
                          },
                        }))
                      }
                      className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-4 text-left text-xs font-medium ${
                        item.done
                          ? 'border-statusMint bg-statusMint/20 text-ink'
                          : 'border-white/15 bg-black/25 text-ink'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span>{item.done ? '✓' : '○'}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Post-Ramadan Habits to Keep
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-muted">
                  {state.eidPrep.postRamadanHabits.map((h, i) => (
                    <li
                      key={`${h}-${i}`}
                      className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-ink"
                    >
                      {h}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newHabit}
                    onChange={(e) => setNewHabit(e.target.value)}
                    placeholder="Add a habit to carry past Eid..."
                    className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-black/35 px-3 text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newHabit.trim()) return;
                      update((prev) => ({
                        ...prev,
                        eidPrep: {
                          ...prev.eidPrep,
                          postRamadanHabits: [
                            ...prev.eidPrep.postRamadanHabits,
                            newHabit.trim(),
                          ],
                        },
                      }));
                      setNewHabit('');
                    }}
                    className="min-h-[44px] rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk"
                  >
                    Add Habit
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </CompanionChrome>
  );
}
