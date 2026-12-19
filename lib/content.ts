import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { DUA_CATEGORIES, type DuaEntry } from '@/lib/duas-filter';

const CONTENT_DIR = resolve(process.cwd(), 'data/content');

function loadJson(filename: string): unknown {
  return JSON.parse(readFileSync(resolve(CONTENT_DIR, filename), 'utf8'));
}

const dailyReminderSchema = z.object({
  day: z.number().int().min(1).max(30),
  title: z.string().min(1),
  reminder: z.string().min(1),
  verified: z.boolean(),
});

const lessonSchema = z.object({
  day: z.number().int().min(1).max(30),
  title: z.string().min(1),
  theme: z.string().min(1),
  reflectionPrompt: z.string().min(1),
  actionItem: z.string().min(1),
  citationNote: z.string().min(1),
  verified: z.boolean(),
});

const sunnahSchema = z.object({
  day: z.number().int().min(1).max(30),
  title: z.string().min(1),
  note: z.string().min(1),
  verified: z.boolean(),
});

const duaSchema = z.object({
  id: z.string().min(1),
  category: z.enum(DUA_CATEGORIES),
  title: z.string().min(1),
  arabic: z.string().min(1),
  transliteration: z.string(),
  meaning: z.string().min(1),
  source: z.string().min(1),
  tags: z.array(z.string()),
  verified: z.boolean(),
});

const guideChecklistItem = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  verified: z.boolean(),
});

const structuredGuideSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().min(1),
  niyyat: z.string().min(1),
  verified: z.boolean(),
  aadab: z.array(z.string().min(1)),
  checklist: z.array(guideChecklistItem),
  khushuTips: z.array(z.string().min(1)),
});

const guidesFileSchema = z.object({
  rescue: z.object({
    title: z.string().min(1),
    subtitle: z.string().min(1),
    reviewNote: z.string().min(1),
    verified: z.boolean(),
    steps: z.array(guideChecklistItem),
  }),
  sisters: z.object({
    title: z.string().min(1),
    subtitle: z.string().min(1),
    reviewNote: z.string().min(1),
    verified: z.boolean(),
    alternatives: z.array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        detail: z.string().min(1),
        verified: z.boolean(),
      }),
    ),
  }),
  tawbahPrompts: z.array(z.string().min(1)),
  salah: structuredGuideSchema,
  itikaf: structuredGuideSchema,
  sunnah_fasts: z.object({
    title: z.string().min(1),
    subtitle: z.string().min(1),
    reviewNote: z.string().min(1),
    verified: z.boolean(),
    sections: z.array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        note: z.string().min(1),
        verified: z.boolean(),
      }),
    ),
  }),
});

export type DailyReminder = z.infer<typeof dailyReminderSchema>;
export type Lesson30Item = z.infer<typeof lessonSchema>;
export type Sunnah30Item = z.infer<typeof sunnahSchema>;
export type GuidesContent = z.infer<typeof guidesFileSchema>;

export function getDailyReminders(): DailyReminder[] {
  return z
    .array(dailyReminderSchema)
    .length(30)
    .parse(loadJson('daily-reminders.json'));
}

export function getDailyReminderForIstDate(isoDate: string): DailyReminder {
  const reminders = getDailyReminders();
  const [y, m, d] = isoDate.split('-').map(Number);
  const start = Date.UTC(y, 0, 0);
  const current = Date.UTC(y, (m || 1) - 1, d || 1);
  const dayOfYear = Math.max(1, Math.floor((current - start) / 86_400_000));
  return reminders[(dayOfYear - 1) % reminders.length];
}

export function getLessons30(): Lesson30Item[] {
  return z.array(lessonSchema).length(30).parse(loadJson('lessons-30.json'));
}

export function getSunnah30(): Sunnah30Item[] {
  return z.array(sunnahSchema).length(30).parse(loadJson('sunnah-30.json'));
}

export function getDuas(): DuaEntry[] {
  return z.array(duaSchema).min(1).parse(loadJson('duas.json'));
}

export function getGuides(): GuidesContent {
  return guidesFileSchema.parse(loadJson('guides.json'));
}
