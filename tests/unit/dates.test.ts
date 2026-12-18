import { describe, expect, it } from 'vitest';
import { formatPostDate, getTodayIST, isValidIsoDate } from '@/lib/dates';

describe('lib/dates (IST Asia/Kolkata)', () => {
  it('computes YYYY-MM-DD in IST around UTC midnight boundary', () => {
    // 2026-12-18 21:05:00 UTC == 2026-12-19 02:35:00 IST
    expect(getTodayIST(new Date('2026-12-18T21:05:00.000Z'))).toBe(
      '2026-12-19',
    );
    // 2026-12-18 18:29:59 UTC == 2026-12-18 23:59:59 IST
    expect(getTodayIST(new Date('2026-12-18T18:29:59.000Z'))).toBe(
      '2026-12-18',
    );
    // 2026-12-18 18:30:00 UTC == 2026-12-19 00:00:00 IST
    expect(getTodayIST(new Date('2026-12-18T18:30:00.000Z'))).toBe(
      '2026-12-19',
    );
  });

  it('validates real calendar ISO dates strictly', () => {
    expect(isValidIsoDate('2026-12-19')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2025-02-29')).toBe(false);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('19-12-2026')).toBe(false);
    expect(isValidIsoDate('2026-12-19T00:00:00Z')).toBe(false);
  });

  it('formats valid ISO dates cleanly', () => {
    expect(formatPostDate('2026-12-19')).toContain('2026');
    expect(formatPostDate('not-a-date')).toBe('not-a-date');
  });
});
