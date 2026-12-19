import { getTodayIST, isValidIsoDate } from '@/lib/dates';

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

export type SalahChecklist = {
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  taraweeh: boolean;
};

export type HifzStatus = 'not_started' | 'memorizing' | 'revising' | 'mastered';

export type HifzSurahItem = {
  id: string;
  name: string;
  ayahRange: string;
  status: HifzStatus;
  notes: string;
};

export type Last10NightItem = {
  night: number; // 21..30
  quran: boolean;
  dua: boolean;
  charity: boolean;
  tahajjud: boolean;
  note: string;
};

export type SuhoorIftarEntry = {
  suhoor: string;
  iftar: string;
  waterCups: number; // 0..12
  prepDone: boolean;
};

export type SadaqahEntry = {
  id: string;
  date: string;
  description: string;
  category: 'charity' | 'food' | 'kindness' | 'other';
};

export type WorkStudyBlock = {
  id: string;
  slot: string;
  focus: string;
};

export type EidPrepItem = {
  id: string;
  label: string;
  done: boolean;
};

export type ShukrEntry = {
  id: string;
  date: string;
  text: string;
};

export type TawbahEntry = {
  id: string;
  date: string;
  prompt: string;
  note: string;
};

export type TahajjudNightEntry = {
  night: number; // 1..30
  done: boolean;
  rakats: string;
  note: string;
};

export type QirtasCompanionState = {
  version: 1;
  salahDaily: Record<string, SalahChecklist>;
  quranJuz: {
    goalLabel: string;
    completed: boolean[]; // length 30
  };
  hifzShortSurahs: HifzSurahItem[];
  last10Nights: {
    plan: string;
    nights: Last10NightItem[]; // 21..30
  };
  suhoorIftar: Record<string, SuhoorIftarEntry>;
  sadaqah: SadaqahEntry[];
  workStudy: WorkStudyBlock[];
  eidPrep: {
    checklist: EidPrepItem[];
    postRamadanHabits: string[];
  };
  shukrEntries: ShukrEntry[];
  tawbahEntries: TawbahEntry[];
  tahajjudNights: TahajjudNightEntry[]; // 1..30
  tahajjudDuaNotes: string;
  sistersMissedFasts: number;
  sistersChecklist: Record<string, boolean>;
  lessonsDone: number[]; // unique days 1..30
  sunnah30Done: number[]; // unique days 1..30
  sunnahFasts: {
    shawwal: boolean[]; // length 6
    arafah: boolean;
    ashura: boolean[]; // length 2
    monThuDates: string[]; // ISO dates
  };
  updatedAt: string;
};

export type QirtasFullBackup = {
  format: 'qirtas-backup-v1';
  exportedAt: string;
  progress: QirtasProgress;
  companion: QirtasCompanionState;
};

export const PROGRESS_STORAGE_KEY = 'qirtas:progress:v1';
export const COMPANION_STORAGE_KEY = 'qirtas:companion:v1';
export const MAX_BACKUP_IMPORT_BYTES = 262_144; // 256 KB

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const HIFZ_STATUSES: readonly HifzStatus[] = [
  'not_started',
  'memorizing',
  'revising',
  'mastered',
];
const SADAQAH_CATEGORIES = ['charity', 'food', 'kindness', 'other'] as const;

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

export function createEmptySalahChecklist(): SalahChecklist {
  return {
    fajr: false,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
    taraweeh: false,
  };
}

export function createDefaultCompanionState(): QirtasCompanionState {
  return {
    version: 1,
    salahDaily: {},
    quranJuz: {
      goalLabel: '1 Juz per day',
      completed: Array.from({ length: 30 }, () => false),
    },
    hifzShortSurahs: [
      {
        id: 'al-fatihah',
        name: 'Al-Fatihah',
        ayahRange: '1–7',
        status: 'mastered',
        notes: '',
      },
      {
        id: 'al-ikhlas',
        name: 'Al-Ikhlas',
        ayahRange: '1–4',
        status: 'revising',
        notes: '',
      },
      {
        id: 'al-falaq',
        name: 'Al-Falaq',
        ayahRange: '1–5',
        status: 'not_started',
        notes: '',
      },
      {
        id: 'an-nas',
        name: 'An-Nas',
        ayahRange: '1–6',
        status: 'not_started',
        notes: '',
      },
      {
        id: 'al-kawthar',
        name: 'Al-Kawthar',
        ayahRange: '1–3',
        status: 'not_started',
        notes: '',
      },
      {
        id: 'al-asr',
        name: 'Al-Asr',
        ayahRange: '1–3',
        status: 'not_started',
        notes: '',
      },
      {
        id: 'an-nasr',
        name: 'An-Nasr',
        ayahRange: '1–3',
        status: 'not_started',
        notes: '',
      },
    ],
    last10Nights: {
      plan: '',
      nights: Array.from({ length: 10 }, (_, idx) => ({
        night: 21 + idx,
        quran: false,
        dua: false,
        charity: false,
        tahajjud: false,
        note: '',
      })),
    },
    suhoorIftar: {},
    sadaqah: [],
    workStudy: [
      { id: 'slot-1', slot: 'Pre-Fajr', focus: 'Suhoor & quiet du’a' },
      { id: 'slot-2', slot: 'Morning Block', focus: 'Deep study / work' },
      { id: 'slot-3', slot: 'Midday Reset', focus: 'Dhuhr + short rest' },
      { id: 'slot-4', slot: 'Pre-Iftar', focus: 'Du’a & simple prep' },
    ],
    eidPrep: {
      checklist: [
        {
          id: 'fitr',
          label: 'Confirm Zakat al-Fitr / charity obligation early',
          done: false,
        },
        {
          id: 'prep',
          label: 'Complete home & clothes prep before final odd nights',
          done: false,
        },
        {
          id: 'greetings',
          label: 'Plan warm Eid greetings for parents & relatives',
          done: false,
        },
      ],
      postRamadanHabits: [
        'Keep 5 Fard prayers protected on time',
        'Read 1 page of Qur’an daily',
      ],
    },
    shukrEntries: [],
    tawbahEntries: [],
    tahajjudNights: Array.from({ length: 30 }, (_, idx) => ({
      night: idx + 1,
      done: false,
      rakats: '',
      note: '',
    })),
    tahajjudDuaNotes: '',
    sistersMissedFasts: 0,
    sistersChecklist: {},
    lessonsDone: [],
    sunnah30Done: [],
    sunnahFasts: {
      shawwal: Array.from({ length: 6 }, () => false),
      arafah: false,
      ashura: [false, false],
      monThuDates: [],
    },
    updatedAt: new Date(0).toISOString(),
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

function isSafeRecordKey(key: string): boolean {
  return key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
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

export function sanitizeCompanionState(input: unknown): QirtasCompanionState {
  const fallback = createDefaultCompanionState();
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return fallback;
  }

  const raw = input as Record<string, unknown>;

  // salahDaily
  const salahDaily: Record<string, SalahChecklist> = {};
  if (raw.salahDaily && typeof raw.salahDaily === 'object') {
    for (const [key, val] of Object.entries(raw.salahDaily).slice(0, 120)) {
      if (!isSafeRecordKey(key) || !isValidIsoDate(key)) continue;
      if (!val || typeof val !== 'object') continue;
      const v = val as Record<string, unknown>;
      salahDaily[key] = {
        fajr: Boolean(v.fajr),
        dhuhr: Boolean(v.dhuhr),
        asr: Boolean(v.asr),
        maghrib: Boolean(v.maghrib),
        isha: Boolean(v.isha),
        taraweeh: Boolean(v.taraweeh),
      };
    }
  }

  // quranJuz
  const rawQuran =
    raw.quranJuz && typeof raw.quranJuz === 'object'
      ? (raw.quranJuz as Record<string, unknown>)
      : {};
  const completed = Array.from({ length: 30 }, (_, idx) =>
    Array.isArray(rawQuran.completed)
      ? Boolean(rawQuran.completed[idx])
      : false,
  );

  // hifzShortSurahs
  let hifzShortSurahs = fallback.hifzShortSurahs;
  if (Array.isArray(raw.hifzShortSurahs) && raw.hifzShortSurahs.length > 0) {
    hifzShortSurahs = raw.hifzShortSurahs
      .slice(0, 40)
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object'),
      )
      .map((item, idx) => ({
        id: clampStr(item.id, 60, `surah-${idx + 1}`),
        name: clampStr(item.name, 80, `Surah ${idx + 1}`),
        ayahRange: clampStr(item.ayahRange, 40, '1–3'),
        status: HIFZ_STATUSES.includes(item.status as HifzStatus)
          ? (item.status as HifzStatus)
          : 'not_started',
        notes: clampStr(item.notes, 300),
      }));
  }

  // last10Nights
  const rawLast10 =
    raw.last10Nights && typeof raw.last10Nights === 'object'
      ? (raw.last10Nights as Record<string, unknown>)
      : {};
  const nights: Last10NightItem[] = Array.from({ length: 10 }, (_, idx) => {
    const nightNum = 21 + idx;
    const candidate = Array.isArray(rawLast10.nights)
      ? (rawLast10.nights[idx] as Record<string, unknown> | undefined)
      : undefined;
    return {
      night: nightNum,
      quran: Boolean(candidate?.quran),
      dua: Boolean(candidate?.dua),
      charity: Boolean(candidate?.charity),
      tahajjud: Boolean(candidate?.tahajjud),
      note: clampStr(candidate?.note, 300),
    };
  });

  // suhoorIftar
  const suhoorIftar: Record<string, SuhoorIftarEntry> = {};
  if (raw.suhoorIftar && typeof raw.suhoorIftar === 'object') {
    for (const [key, val] of Object.entries(raw.suhoorIftar).slice(0, 120)) {
      if (!isSafeRecordKey(key) || !isValidIsoDate(key)) continue;
      if (!val || typeof val !== 'object') continue;
      const v = val as Record<string, unknown>;
      suhoorIftar[key] = {
        suhoor: clampStr(v.suhoor, 300),
        iftar: clampStr(v.iftar, 300),
        waterCups: clampInt(v.waterCups, 0, 12, 0),
        prepDone: Boolean(v.prepDone),
      };
    }
  }

  // sadaqah
  const sadaqah: SadaqahEntry[] = Array.isArray(raw.sadaqah)
    ? raw.sadaqah
        .slice(0, 200)
        .filter((x): x is Record<string, unknown> =>
          Boolean(x && typeof x === 'object'),
        )
        .map((x, idx) => ({
          id: clampStr(x.id, 60, `sdq-${idx}`),
          date:
            typeof x.date === 'string' && isValidIsoDate(x.date)
              ? x.date
              : getTodayIST(),
          description: clampStr(x.description, 240),
          category: SADAQAH_CATEGORIES.includes(
            x.category as SadaqahEntry['category'],
          )
            ? (x.category as SadaqahEntry['category'])
            : 'charity',
        }))
        .filter((x) => x.description.trim().length > 0)
    : [];

  // workStudy
  const workStudy: WorkStudyBlock[] =
    Array.isArray(raw.workStudy) && raw.workStudy.length > 0
      ? raw.workStudy
          .slice(0, 24)
          .filter((x): x is Record<string, unknown> =>
            Boolean(x && typeof x === 'object'),
          )
          .map((x, idx) => ({
            id: clampStr(x.id, 60, `ws-${idx}`),
            slot: clampStr(x.slot, 60, `Block ${idx + 1}`),
            focus: clampStr(x.focus, 200),
          }))
      : fallback.workStudy;

  // eidPrep
  const rawEid =
    raw.eidPrep && typeof raw.eidPrep === 'object'
      ? (raw.eidPrep as Record<string, unknown>)
      : {};
  const eidChecklist: EidPrepItem[] =
    Array.isArray(rawEid.checklist) && rawEid.checklist.length > 0
      ? rawEid.checklist
          .slice(0, 30)
          .filter((x): x is Record<string, unknown> =>
            Boolean(x && typeof x === 'object'),
          )
          .map((x, idx) => ({
            id: clampStr(x.id, 60, `eid-${idx}`),
            label: clampStr(x.label, 180),
            done: Boolean(x.done),
          }))
          .filter((x) => x.label.trim().length > 0)
      : fallback.eidPrep.checklist;
  const postRamadanHabits: string[] = Array.isArray(rawEid.postRamadanHabits)
    ? rawEid.postRamadanHabits
        .slice(0, 20)
        .filter(
          (h): h is string => typeof h === 'string' && h.trim().length > 0,
        )
        .map((h) => h.slice(0, 160))
    : fallback.eidPrep.postRamadanHabits;

  // shukrEntries
  const shukrEntries: ShukrEntry[] = Array.isArray(raw.shukrEntries)
    ? raw.shukrEntries
        .slice(0, 200)
        .filter((x): x is Record<string, unknown> =>
          Boolean(x && typeof x === 'object'),
        )
        .map((x, idx) => ({
          id: clampStr(x.id, 60, `shk-${idx}`),
          date:
            typeof x.date === 'string' && isValidIsoDate(x.date)
              ? x.date
              : getTodayIST(),
          text: clampStr(x.text, 800),
        }))
        .filter((x) => x.text.trim().length > 0)
    : [];

  // tawbahEntries
  const tawbahEntries: TawbahEntry[] = Array.isArray(raw.tawbahEntries)
    ? raw.tawbahEntries
        .slice(0, 200)
        .filter((x): x is Record<string, unknown> =>
          Boolean(x && typeof x === 'object'),
        )
        .map((x, idx) => ({
          id: clampStr(x.id, 60, `twb-${idx}`),
          date:
            typeof x.date === 'string' && isValidIsoDate(x.date)
              ? x.date
              : getTodayIST(),
          prompt: clampStr(x.prompt, 240),
          note: clampStr(x.note, 1000),
        }))
        .filter((x) => x.note.trim().length > 0)
    : [];

  // tahajjudNights
  const tahajjudNights: TahajjudNightEntry[] = Array.from(
    { length: 30 },
    (_, idx) => {
      const candidate = Array.isArray(raw.tahajjudNights)
        ? (raw.tahajjudNights[idx] as Record<string, unknown> | undefined)
        : undefined;
      return {
        night: idx + 1,
        done: Boolean(candidate?.done),
        rakats: clampStr(candidate?.rakats, 40),
        note: clampStr(candidate?.note, 400),
      };
    },
  );

  // sistersChecklist
  const sistersChecklist: Record<string, boolean> = {};
  if (raw.sistersChecklist && typeof raw.sistersChecklist === 'object') {
    for (const [key, val] of Object.entries(raw.sistersChecklist).slice(
      0,
      40,
    )) {
      if (!isSafeRecordKey(key)) continue;
      sistersChecklist[key.slice(0, 60)] = Boolean(val);
    }
  }

  const sanitizeDayList = (val: unknown): number[] => {
    if (!Array.isArray(val)) return [];
    const unique = new Set<number>();
    for (const item of val) {
      if (
        typeof item === 'number' &&
        Number.isInteger(item) &&
        item >= 1 &&
        item <= 30
      ) {
        unique.add(item);
      }
    }
    return Array.from(unique).sort((a, b) => a - b);
  };

  const lessonsDone = sanitizeDayList(raw.lessonsDone);
  const sunnah30Done = sanitizeDayList(raw.sunnah30Done);

  const rawFasts =
    raw.sunnahFasts && typeof raw.sunnahFasts === 'object'
      ? (raw.sunnahFasts as Record<string, unknown>)
      : {};
  const sunnahFasts = {
    shawwal: Array.from({ length: 6 }, (_, i) =>
      Array.isArray(rawFasts.shawwal) ? Boolean(rawFasts.shawwal[i]) : false,
    ),
    arafah: Boolean(rawFasts.arafah),
    ashura: Array.from({ length: 2 }, (_, i) =>
      Array.isArray(rawFasts.ashura) ? Boolean(rawFasts.ashura[i]) : false,
    ),
    monThuDates: Array.isArray(rawFasts.monThuDates)
      ? Array.from(
          new Set(
            rawFasts.monThuDates
              .slice(0, 120)
              .filter(
                (d): d is string => typeof d === 'string' && isValidIsoDate(d),
              ),
          ),
        ).sort()
      : [],
  };

  return {
    version: 1,
    salahDaily,
    quranJuz: {
      goalLabel: clampStr(rawQuran.goalLabel, 80, fallback.quranJuz.goalLabel),
      completed,
    },
    hifzShortSurahs,
    last10Nights: {
      plan: clampStr(rawLast10.plan, 600),
      nights,
    },
    suhoorIftar,
    sadaqah,
    workStudy,
    eidPrep: {
      checklist: eidChecklist,
      postRamadanHabits,
    },
    shukrEntries,
    tawbahEntries,
    tahajjudNights,
    tahajjudDuaNotes: clampStr(raw.tahajjudDuaNotes, 1500),
    sistersMissedFasts: clampInt(raw.sistersMissedFasts, 0, 30, 0),
    sistersChecklist,
    lessonsDone,
    sunnah30Done,
    sunnahFasts,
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

export function loadCompanionState(): QirtasCompanionState {
  if (typeof window === 'undefined') return createDefaultCompanionState();
  try {
    const raw = window.localStorage.getItem(COMPANION_STORAGE_KEY);
    if (!raw) return createDefaultCompanionState();
    return sanitizeCompanionState(JSON.parse(raw));
  } catch {
    return createDefaultCompanionState();
  }
}

export function saveCompanionState(
  next: QirtasCompanionState,
): QirtasCompanionState {
  const normalized = sanitizeCompanionState({
    ...next,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        COMPANION_STORAGE_KEY,
        JSON.stringify(normalized),
      );
    } catch {
      // Ignore quota / privacy mode storage errors cleanly.
    }
  }
  return normalized;
}

export function exportProgressJson(progress: QirtasProgress): string {
  return JSON.stringify(progress, null, 2);
}

export function importProgressJson(jsonText: string): QirtasProgress {
  if (jsonText.length > MAX_BACKUP_IMPORT_BYTES) {
    throw new Error('Backup JSON exceeds the 256 KB limit.');
  }
  const parsed = JSON.parse(jsonText) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid progress JSON.');
  }
  return saveProgress(sanitizeProgress(parsed));
}

export function exportFullBackupJson(
  progress: QirtasProgress,
  companion: QirtasCompanionState,
): string {
  const backup: QirtasFullBackup = {
    format: 'qirtas-backup-v1',
    exportedAt: new Date().toISOString(),
    progress: sanitizeProgress(progress),
    companion: sanitizeCompanionState(companion),
  };
  return JSON.stringify(backup, null, 2);
}

export function importFullBackupJson(jsonText: string): QirtasFullBackup {
  if (new TextEncoder().encode(jsonText).byteLength > MAX_BACKUP_IMPORT_BYTES) {
    throw new Error('Backup file is too large (max 256 KB).');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup JSON must be an object.');
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.format !== 'qirtas-backup-v1') {
    throw new Error('Unsupported backup format (expected qirtas-backup-v1).');
  }

  const progress = saveProgress(sanitizeProgress(rec.progress));
  const companion = saveCompanionState(sanitizeCompanionState(rec.companion));
  return {
    format: 'qirtas-backup-v1',
    exportedAt: new Date().toISOString(),
    progress,
    companion,
  };
}
