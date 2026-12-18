export type DayEntry = {
  day: string;
  salah: number; // 0..5
  quranPages: number; // 0..20
};

export type QirtasProgress = {
  version: 1;
  salahToday: number; // 0..5
  juzCompleted: number; // 0..30
  week: DayEntry[];
  updatedAt: string;
};

export const PROGRESS_STORAGE_KEY = 'qirtas:progress:v1';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function createDefaultProgress(): QirtasProgress {
  return {
    version: 1,
    salahToday: 3,
    juzCompleted: 6,
    week: [
      { day: 'Mon', salah: 3, quranPages: 4 },
      { day: 'Tue', salah: 4, quranPages: 6 },
      { day: 'Wed', salah: 3, quranPages: 5 },
      { day: 'Thu', salah: 5, quranPages: 8 },
      { day: 'Fri', salah: 5, quranPages: 12 },
      { day: 'Sat', salah: 4, quranPages: 7 },
      { day: 'Sun', salah: 3, quranPages: 6 },
    ],
    updatedAt: new Date(0).toISOString(),
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function sanitizeProgress(input: unknown): QirtasProgress {
  const fallback = createDefaultProgress();
  if (!input || typeof input !== 'object') return fallback;

  const raw = input as Partial<QirtasProgress>;
  const salahToday = clampInt(raw.salahToday, 0, 5, fallback.salahToday);
  const juzCompleted = clampInt(raw.juzCompleted, 0, 30, fallback.juzCompleted);

  const week: DayEntry[] = DAY_LABELS.map((label, idx) => {
    const candidate = Array.isArray(raw.week) ? raw.week[idx] : undefined;
    const base = fallback.week[idx];
    if (!candidate || typeof candidate !== 'object') return base;
    const c = candidate as Partial<DayEntry>;
    return {
      day: label,
      salah: clampInt(c.salah, 0, 5, base.salah),
      quranPages: clampInt(c.quranPages, 0, 20, base.quranPages),
    };
  });

  return {
    version: 1,
    salahToday,
    juzCompleted,
    week,
    updatedAt:
      typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export function loadProgress(): QirtasProgress {
  if (typeof window === 'undefined') return createDefaultProgress();
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(next: QirtasProgress): QirtasProgress {
  const normalized = sanitizeProgress({
    ...next,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        PROGRESS_STORAGE_KEY,
        JSON.stringify(normalized),
      );
    } catch {
      // Ignore quota / privacy mode storage errors cleanly.
    }
  }
  return normalized;
}

export function resetProgress(): QirtasProgress {
  const empty: QirtasProgress = {
    version: 1,
    salahToday: 0,
    juzCompleted: 0,
    week: DAY_LABELS.map((day) => ({ day, salah: 0, quranPages: 0 })),
    updatedAt: new Date().toISOString(),
  };
  return saveProgress(empty);
}

export function exportProgressJson(progress: QirtasProgress): string {
  return JSON.stringify(progress, null, 2);
}

export function importProgressJson(jsonText: string): QirtasProgress {
  const parsed = JSON.parse(jsonText) as unknown;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid progress JSON.');
  }
  return saveProgress(sanitizeProgress(parsed));
}
