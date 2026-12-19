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
