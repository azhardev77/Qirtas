import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getDailyNameForIstDate,
  getDailyReminderForIstDate,
  getDailyReminders,
  getDuas,
  getGuides,
  getLessons30,
  getNames99,
  getProphetsStories,
  getSeerahTimeline,
  getSunnah30,
} from '@/lib/content';
import { filterDuas } from '@/lib/duas-filter';
import {
  createDefaultCompanionState,
  sanitizeCompanionState,
} from '@/lib/progress-store';

describe('lib/content & filterDuas & progress-store backward compat', () => {
  it('validates all Checkpoint 5B.2 content JSON files cleanly', () => {
    expect(getDailyReminders()).toHaveLength(30);
    expect(getLessons30()).toHaveLength(30);
    expect(getSunnah30()).toHaveLength(30);
    expect(getDuas().length).toBeGreaterThanOrEqual(6);

    const guides = getGuides();
    expect(guides.rescue.steps.length).toBeGreaterThanOrEqual(5);
    expect(guides.sisters.alternatives.length).toBeGreaterThanOrEqual(5);
    expect(guides.salah.checklist.length).toBeGreaterThanOrEqual(5);
    expect(guides.itikaf.checklist.length).toBeGreaterThanOrEqual(4);
    expect(guides.sunnah_fasts.sections.length).toBe(4);

    const r1 = getDailyReminderForIstDate('2026-12-19');
    const r2 = getDailyReminderForIstDate('2026-12-19');
    expect(r1).toEqual(r2);
  });

  it('validates Checkpoint 5B.3 library JSON files (99 Names, Seerah, Prophets)', () => {
    const names = getNames99();
    expect(names).toHaveLength(99);
    expect(names[0]?.number).toBe(1);
    expect(names[98]?.number).toBe(99);
    expect(getDailyNameForIstDate('2026-12-19')).toEqual(
      getDailyNameForIstDate('2026-12-19'),
    );

    const seerah = getSeerahTimeline();
    expect(seerah.length).toBeGreaterThanOrEqual(4);
    expect(seerah[0]?.order).toBeLessThanOrEqual(
      seerah[seerah.length - 1]!.order,
    );

    const prophets = getProphetsStories();
    expect(prophets.length).toBeGreaterThanOrEqual(4);
    expect(prophets[0]?.order).toBeLessThanOrEqual(
      prophets[prophets.length - 1]!.order,
    );
  });

  it('never misrepresents verified:false entries or placeholder text as verified', () => {
    const contentDir = resolve(process.cwd(), 'data/content');
    const placeholderRegex =
      /pending review|\[verified |\[primary source|\[school-specific|\[exact fiqh/i;

    function assertNoPlaceholderVerified(node: unknown, label: string) {
      if (Array.isArray(node)) {
        node.forEach((item, idx) =>
          assertNoPlaceholderVerified(item, `${label}[${idx}]`),
        );
        return;
      }
      if (node && typeof node === 'object') {
        const record = node as Record<string, unknown>;
        if (record.verified === true) {
          const ownStrings = Object.values(record).filter(
            (v): v is string => typeof v === 'string',
          );
          for (const str of ownStrings) {
            expect(
              placeholderRegex.test(str),
              `${label} has placeholder text "${str}" but verified=true`,
            ).toBe(false);
          }
        }
        for (const [k, v] of Object.entries(record)) {
          assertNoPlaceholderVerified(v, `${label}.${k}`);
        }
      }
    }

    for (const file of readdirSync(contentDir).filter((f) =>
      f.endsWith('.json'),
    )) {
      const parsed = JSON.parse(
        readFileSync(resolve(contentDir, file), 'utf8'),
      );
      assertNoPlaceholderVerified(parsed, file);
    }

    // Verify lib/content.ts loaders preserve exact verified booleans from raw JSON
    const rawDuas = JSON.parse(
      readFileSync(resolve(contentDir, 'duas.json'), 'utf8'),
    ) as Array<{ id: string; verified: boolean }>;
    expect(getDuas().map((d) => ({ id: d.id, verified: d.verified }))).toEqual(
      rawDuas.map((d) => ({ id: d.id, verified: d.verified })),
    );

    const rawNames = JSON.parse(
      readFileSync(resolve(contentDir, 'names-99.json'), 'utf8'),
    ) as Array<{ number: number; verified: boolean }>;
    expect(
      getNames99().map((n) => ({ number: n.number, verified: n.verified })),
    ).toEqual(
      rawNames.map((n) => ({ number: n.number, verified: n.verified })),
    );

    const rawLessons = JSON.parse(
      readFileSync(resolve(contentDir, 'lessons-30.json'), 'utf8'),
    ) as Array<{ day: number; verified: boolean }>;
    expect(
      getLessons30().map((l) => ({ day: l.day, verified: l.verified })),
    ).toEqual(rawLessons.map((l) => ({ day: l.day, verified: l.verified })));

    const rawSunnah = JSON.parse(
      readFileSync(resolve(contentDir, 'sunnah-30.json'), 'utf8'),
    ) as Array<{ day: number; verified: boolean }>;
    expect(
      getSunnah30().map((s) => ({ day: s.day, verified: s.verified })),
    ).toEqual(rawSunnah.map((s) => ({ day: s.day, verified: s.verified })));

    const rawReminders = JSON.parse(
      readFileSync(resolve(contentDir, 'daily-reminders.json'), 'utf8'),
    ) as Array<{ day: number; verified: boolean }>;
    expect(
      getDailyReminders().map((r) => ({ day: r.day, verified: r.verified })),
    ).toEqual(rawReminders.map((r) => ({ day: r.day, verified: r.verified })));

    const rawSeerah = JSON.parse(
      readFileSync(resolve(contentDir, 'seerah.json'), 'utf8'),
    ) as Array<{ id: string; verified: boolean }>;
    expect(
      getSeerahTimeline().map((s) => ({ id: s.id, verified: s.verified })),
    ).toEqual(rawSeerah.map((s) => ({ id: s.id, verified: s.verified })));

    const rawProphets = JSON.parse(
      readFileSync(resolve(contentDir, 'prophets.json'), 'utf8'),
    ) as Array<{ id: string; verified: boolean }>;
    expect(
      getProphetsStories().map((p) => ({ id: p.id, verified: p.verified })),
    ).toEqual(rawProphets.map((p) => ({ id: p.id, verified: p.verified })));

    const rawGuides = JSON.parse(
      readFileSync(resolve(contentDir, 'guides.json'), 'utf8'),
    ) as {
      rescue: { verified: boolean };
      sisters: { verified: boolean };
      salah: { verified: boolean };
      itikaf: { verified: boolean };
      sunnah_fasts: { verified: boolean };
    };
    const loadedGuides = getGuides();
    expect(loadedGuides.rescue.verified).toBe(rawGuides.rescue.verified);
    expect(loadedGuides.sisters.verified).toBe(rawGuides.sisters.verified);
    expect(loadedGuides.salah.verified).toBe(rawGuides.salah.verified);
    expect(loadedGuides.itikaf.verified).toBe(rawGuides.itikaf.verified);
    expect(loadedGuides.sunnah_fasts.verified).toBe(
      rawGuides.sunnah_fasts.verified,
    );
  });

  it('filters du’as by category and search query across title/tags/meaning', () => {
    const duas = getDuas();
    expect(filterDuas(duas, 'travel', '')).toHaveLength(2);
    expect(filterDuas(duas, '', 'iftar').length).toBeGreaterThanOrEqual(1);
    expect(filterDuas(duas, 'food', 'safar')).toHaveLength(0);
  });

  it('keeps older companion backups backward compatible with lessonsDone/sunnah30Done/sunnahFasts', () => {
    const legacy = {
      version: 1,
      salahDaily: {},
      quranJuz: { goalLabel: '1 Juz', completed: [true] },
    };
    const sanitized = sanitizeCompanionState(legacy);
    expect(sanitized.lessonsDone).toEqual([]);
    expect(sanitized.sunnah30Done).toEqual([]);
    expect(sanitized.sunnahFasts.shawwal).toHaveLength(6);
    expect(sanitized.sunnahFasts.ashura).toHaveLength(2);

    const updated = sanitizeCompanionState({
      ...createDefaultCompanionState(),
      lessonsDone: [5, 1, 5, 99],
      sunnah30Done: [2, 0, 30],
      sunnahFasts: {
        shawwal: [true, false, true],
        arafah: true,
        ashura: [true],
        monThuDates: ['2026-12-21', 'bad-date', '2026-12-21'],
      },
    });
    expect(updated.lessonsDone).toEqual([1, 5]);
    expect(updated.sunnah30Done).toEqual([2, 30]);
    expect(updated.sunnahFasts.arafah).toBe(true);
    expect(updated.sunnahFasts.monThuDates).toEqual(['2026-12-21']);
  });
});
