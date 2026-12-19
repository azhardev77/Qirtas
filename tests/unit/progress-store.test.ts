import { afterEach, describe, expect, it } from 'vitest';
import {
  COMPANION_STORAGE_KEY,
  MAX_BACKUP_IMPORT_BYTES,
  PROGRESS_STORAGE_KEY,
  createDefaultCompanionState,
  createDefaultProgress,
  exportFullBackupJson,
  importFullBackupJson,
  loadCompanionState,
  loadProgress,
  sanitizeCompanionState,
  saveCompanionState,
  saveProgress,
} from '@/lib/progress-store';

describe('lib/progress-store extended companion & backup validation', () => {
  afterEach(() => {
    // Vitest node environment has no window unless stubbed; cleanup safely
    if (typeof window !== 'undefined') {
      window.localStorage.clear();
    }
  });

  it('keeps Phase 3 progress schema backward compatible', () => {
    const p = createDefaultProgress();
    expect(p.version).toBe(1);
    expect(p.salahToday).toBe(3);
    expect(p.juzCompleted).toBe(6);
    expect(PROGRESS_STORAGE_KEY).toBe('qirtas:progress:v1');
    expect(COMPANION_STORAGE_KEY).toBe('qirtas:companion:v1');
  });

  it('sanitizes invalid keys, dates, prototype pollution, and bounds', () => {
    const polluted = JSON.parse(
      '{"__proto__":{"polluted":true},"salahDaily":{"bad-date":{"fajr":true},"2026-12-19":{"fajr":1,"isha":0}},"quranJuz":{"completed":[true,false]},"sistersMissedFasts":999,"hifzShortSurahs":[{"id":"s1","name":"Al-Ikhlas","ayahRange":"1-4","status":"invalid_status","notes":"ok"}]}',
    );
    const clean = sanitizeCompanionState(polluted);
    expect(Object.keys(clean.salahDaily)).toEqual(['2026-12-19']);
    expect(clean.salahDaily['2026-12-19'].fajr).toBe(true);
    expect(clean.quranJuz.completed).toHaveLength(30);
    expect(clean.quranJuz.completed[0]).toBe(true);
    expect(clean.sistersMissedFasts).toBe(30);
    expect(clean.hifzShortSurahs[0].status).toBe('not_started');
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('exports and imports valid backup JSON and rejects malformed or oversized payloads', () => {
    const p = createDefaultProgress();
    const c = createDefaultCompanionState();
    c.quranJuz.completed[0] = true;
    c.shukrEntries = [{ id: '1', date: '2026-12-19', text: 'Alhamdulillah' }];

    const json = exportFullBackupJson(p, c);
    const restored = importFullBackupJson(json);
    expect(restored.format).toBe('qirtas-backup-v1');
    expect(restored.companion.quranJuz.completed[0]).toBe(true);
    expect(restored.companion.shukrEntries[0].text).toBe('Alhamdulillah');

    expect(() => importFullBackupJson('not json')).toThrow(/Invalid JSON/);
    expect(() => importFullBackupJson('{"format":"wrong"}')).toThrow(
      /Unsupported backup format/,
    );
    const oversized = JSON.stringify({
      format: 'qirtas-backup-v1',
      pad: 'x'.repeat(MAX_BACKUP_IMPORT_BYTES + 100),
    });
    expect(() => importFullBackupJson(oversized)).toThrow(/too large/);
    // SSR-safe getters work without window
    expect(loadProgress().version).toBe(1);
    expect(loadCompanionState().version).toBe(1);
    expect(saveProgress(p).version).toBe(1);
    expect(saveCompanionState(c).version).toBe(1);
  });
});
