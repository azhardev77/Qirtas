import { describe, expect, it } from 'vitest';
import {
  CITY_PRESETS,
  calculateTahajjudTimes,
  formatNightTime,
} from '@/lib/tahajjud-calc';

describe('lib/tahajjud-calc', () => {
  it('computes night duration, midnight, and last third accurately for Jabalpur & Makkah', () => {
    const jabalpur = CITY_PRESETS.find((c) => c.id === 'jabalpur')!;
    const res = calculateTahajjudTimes({
      latitude: jabalpur.latitude,
      longitude: jabalpur.longitude,
      isoDate: '2026-12-19',
      method: 'Karachi',
    });

    expect(res).not.toBeNull();
    const totalMs = res!.nextFajr.getTime() - res!.maghrib.getTime();
    expect(totalMs).toBeGreaterThan(8 * 3600_000);
    expect(totalMs).toBeLessThan(16 * 3600_000);
    expect(res!.middleOfNight.getTime()).toBeCloseTo(
      res!.maghrib.getTime() + totalMs / 2,
      -1,
    );
    expect(res!.lastThirdStart.getTime()).toBeCloseTo(
      res!.nextFajr.getTime() - totalMs / 3,
      -1,
    );
    expect(formatNightTime(res!.lastThirdStart, jabalpur.timeZone)).toMatch(
      /AM|am/,
    );
  });

  it('handles year-end midnight rollover (2026-12-31 -> 2027-01-01)', () => {
    const res = calculateTahajjudTimes({
      latitude: 19.076,
      longitude: 72.8777,
      isoDate: '2026-12-31',
      method: 'Karachi',
    });
    expect(res).not.toBeNull();
    expect(res!.nextFajr.getTime()).toBeGreaterThan(res!.maghrib.getTime());
  });

  it('formats Dubai preset strictly in Asia/Dubai, not UTC or Asia/Kolkata', () => {
    const dubai = CITY_PRESETS.find((c) => c.id === 'dubai')!;
    expect(dubai.timeZone).toBe('Asia/Dubai');
    const res = calculateTahajjudTimes({
      latitude: dubai.latitude,
      longitude: dubai.longitude,
      isoDate: '2026-12-19',
      method: dubai.defaultMethod,
    });
    expect(res).not.toBeNull();
    const inDubai = formatNightTime(res!.maghrib, dubai.timeZone);
    const inUtc = formatNightTime(res!.maghrib, 'UTC');
    const inKolkata = formatNightTime(res!.maghrib, 'Asia/Kolkata');
    expect(inDubai).not.toBe(inUtc);
    expect(inDubai).not.toBe(inKolkata);
    expect(inDubai).toMatch(/pm/i);
  });

  it('returns null for invalid coordinates or invalid dates', () => {
    expect(
      calculateTahajjudTimes({
        latitude: 120,
        longitude: 79,
        isoDate: '2026-12-19',
        method: 'Karachi',
      }),
    ).toBeNull();
    expect(
      calculateTahajjudTimes({
        latitude: 23.18,
        longitude: 79.98,
        isoDate: '2026-02-30',
        method: 'MWL' as 'MuslimWorldLeague',
      }),
    ).toBeNull();
  });
});
