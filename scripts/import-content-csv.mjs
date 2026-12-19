#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const CONTENT_DIR = resolve(process.cwd(), 'data/content');
const TEMPLATES_DIR = resolve(process.cwd(), 'docs/content-templates');

export const TARGET_HEADERS = {
  duas: [
    'id',
    'category',
    'title',
    'arabic',
    'transliteration',
    'meaning',
    'source',
    'tags',
    'verified',
  ],
  'lessons-30': [
    'day',
    'title',
    'theme',
    'reflectionPrompt',
    'actionItem',
    'citationNote',
    'verified',
  ],
  'sunnah-30': ['day', 'title', 'note', 'verified'],
  'daily-reminders': ['day', 'title', 'reminder', 'verified'],
  'names-99': [
    'number',
    'arabic',
    'transliteration',
    'meaning',
    'fazilat',
    'verified',
  ],
  seerah: ['id', 'order', 'period', 'title', 'summary', 'citation', 'verified'],
  prophets: [
    'id',
    'order',
    'name',
    'theme',
    'summary',
    'storySlot',
    'citation',
    'verified',
  ],
  'ramadan-planner': [
    'section',
    'key',
    'field1',
    'field2',
    'field3',
    'field4',
    'verified',
  ],
  'tahajjud-planner': [
    'section',
    'key',
    'field1',
    'field2',
    'field3',
    'field4',
    'verified',
  ],
};

const DUA_CATEGORIES = [
  'morning_evening',
  'travel',
  'food',
  'hardship',
  'ramadan',
  'general',
];

const duasSchema = z
  .array(
    z.object({
      id: z.string().min(1),
      category: z.enum(DUA_CATEGORIES),
      title: z.string().min(1),
      arabic: z.string().min(1),
      transliteration: z.string(),
      meaning: z.string().min(1),
      source: z.string().min(1),
      tags: z.array(z.string()),
      verified: z.boolean(),
    }),
  )
  .min(1);

const lessons30Schema = z
  .array(
    z.object({
      day: z.number().int().min(1).max(30),
      title: z.string().min(1),
      theme: z.string().min(1),
      reflectionPrompt: z.string().min(1),
      actionItem: z.string().min(1),
      citationNote: z.string().min(1),
      verified: z.boolean(),
    }),
  )
  .length(30);

const sunnah30Schema = z
  .array(
    z.object({
      day: z.number().int().min(1).max(30),
      title: z.string().min(1),
      note: z.string().min(1),
      verified: z.boolean(),
    }),
  )
  .length(30);

const dailyRemindersSchema = z
  .array(
    z.object({
      day: z.number().int().min(1).max(30),
      title: z.string().min(1),
      reminder: z.string().min(1),
      verified: z.boolean(),
    }),
  )
  .length(30);

const names99Schema = z
  .array(
    z.object({
      number: z.number().int().min(1).max(99),
      arabic: z.string().min(1),
      transliteration: z.string().min(1),
      meaning: z.string().min(1),
      fazilat: z.string().min(1),
      verified: z.boolean(),
    }),
  )
  .length(99);

const seerahSchema = z
  .array(
    z.object({
      id: z.string().min(1),
      order: z.number().int().positive(),
      period: z.string().min(1),
      title: z.string().min(1),
      summary: z.string().min(1),
      citation: z.string().min(1),
      verified: z.boolean(),
    }),
  )
  .min(1);

const prophetsSchema = z
  .array(
    z.object({
      id: z.string().min(1),
      order: z.number().int().positive(),
      name: z.string().min(1),
      theme: z.string().min(1),
      summary: z.string().min(1),
      storySlot: z.string().min(1),
      citation: z.string().min(1),
      verified: z.boolean(),
    }),
  )
  .min(1);

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 (incl. Arabic), BOM stripping,
 * quoted fields with embedded commas, escaped quotes (""), and CRLF/LF newlines.
 */
export function parseCsv(input) {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      if (field.length > 0) {
        throw new Error(`Unexpected quote mid-field at row ${rows.length + 1}`);
      }
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Unterminated quoted field in CSV input.');
  }
  row.push(field);
  if (row.some((cell) => cell.length > 0)) rows.push(row);

  if (rows.length === 0) {
    throw new Error('CSV input is empty.');
  }

  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((cols, idx) => {
    if (cols.length !== headers.length) {
      throw new Error(
        `Row ${idx + 2} has ${cols.length} columns, expected ${headers.length}.`,
      );
    }
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = cols[c];
    }
    return obj;
  });

  return { headers, records };
}

export function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeCsv(headers, records) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const rec of records) {
    lines.push(headers.map((h) => csvEscape(rec[h] ?? '')).join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function parseVerifiedFlag(raw, rowLabel) {
  const val = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (val === 'true' || val === '1' || val === 'yes') return true;
  if (val === 'false' || val === '0' || val === 'no' || val === '')
    return false;
  throw new Error(
    `Invalid verified value "${raw}" at ${rowLabel} (use true or false).`,
  );
}

function parseIntField(raw, label) {
  const n = Number(String(raw ?? '').trim());
  if (!Number.isInteger(n)) {
    throw new Error(`Invalid integer "${raw}" for ${label}.`);
  }
  return n;
}

function assertHeaders(target, actualHeaders) {
  const expected = TARGET_HEADERS[target];
  if (!expected) {
    throw new Error(
      `Unsupported target "${target}". Valid targets: ${Object.keys(TARGET_HEADERS).join(', ')}`,
    );
  }
  const missing = expected.filter((h) => !actualHeaders.includes(h));
  if (missing.length > 0) {
    throw new Error(
      `Missing required CSV column(s) for "${target}": ${missing.join(', ')}`,
    );
  }
}

export function convertRowsToTarget(target, headers, records, existingJson) {
  assertHeaders(target, headers);

  if (target === 'duas') {
    const items = records.map((r, i) => ({
      id: r.id.trim(),
      category: r.category.trim(),
      title: r.title.trim(),
      arabic: r.arabic.trim(),
      transliteration: r.transliteration.trim(),
      meaning: r.meaning.trim(),
      source: r.source.trim(),
      tags: r.tags
        .split('|')
        .map((t) => t.trim())
        .filter(Boolean),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return duasSchema.parse(items);
  }

  if (target === 'lessons-30') {
    const items = records.map((r, i) => ({
      day: parseIntField(r.day, `row ${i + 2} day`),
      title: r.title.trim(),
      theme: r.theme.trim(),
      reflectionPrompt: r.reflectionPrompt.trim(),
      actionItem: r.actionItem.trim(),
      citationNote: r.citationNote.trim(),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return lessons30Schema.parse(items.sort((a, b) => a.day - b.day));
  }

  if (target === 'sunnah-30') {
    const items = records.map((r, i) => ({
      day: parseIntField(r.day, `row ${i + 2} day`),
      title: r.title.trim(),
      note: r.note.trim(),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return sunnah30Schema.parse(items.sort((a, b) => a.day - b.day));
  }

  if (target === 'daily-reminders') {
    const items = records.map((r, i) => ({
      day: parseIntField(r.day, `row ${i + 2} day`),
      title: r.title.trim(),
      reminder: r.reminder.trim(),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return dailyRemindersSchema.parse(items.sort((a, b) => a.day - b.day));
  }

  if (target === 'names-99') {
    const items = records.map((r, i) => ({
      number: parseIntField(r.number, `row ${i + 2} number`),
      arabic: r.arabic.trim(),
      transliteration: r.transliteration.trim(),
      meaning: r.meaning.trim(),
      fazilat: r.fazilat.trim(),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return names99Schema.parse(items.sort((a, b) => a.number - b.number));
  }

  if (target === 'seerah') {
    const items = records.map((r, i) => ({
      id: r.id.trim(),
      order: parseIntField(r.order, `row ${i + 2} order`),
      period: r.period.trim(),
      title: r.title.trim(),
      summary: r.summary.trim(),
      citation: r.citation.trim(),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return seerahSchema.parse(items.sort((a, b) => a.order - b.order));
  }

  if (target === 'prophets') {
    const items = records.map((r, i) => ({
      id: r.id.trim(),
      order: parseIntField(r.order, `row ${i + 2} order`),
      name: r.name.trim(),
      theme: r.theme.trim(),
      summary: r.summary.trim(),
      storySlot: r.storySlot.trim(),
      citation: r.citation.trim(),
      verified: parseVerifiedFlag(r.verified, `row ${i + 2}`),
    }));
    return prophetsSchema.parse(items.sort((a, b) => a.order - b.order));
  }

  if (target === 'ramadan-planner') {
    const base = structuredClone(existingJson);
    const dailyLessons = [];
    const sunnah30 = [];
    const behnonAlternatives = [];
    const sunnahRoze = [];
    const duaMap = new Map(
      (base.duaCategories ?? []).map((cat) => [
        cat.id,
        { ...cat, entries: [] },
      ]),
    );
    const placeholders = { ...(base.religiousPlaceholders ?? {}) };

    records.forEach((r, i) => {
      const section = r.section.trim();
      const key = r.key.trim();
      const verified = parseVerifiedFlag(r.verified, `row ${i + 2}`);
      if (section === 'dailyLessons') {
        dailyLessons.push({
          day: parseIntField(key, `row ${i + 2} key`),
          theme: r.field1.trim(),
          prompt: r.field2.trim(),
          verified,
        });
      } else if (section === 'duaCategories') {
        if (!duaMap.has(key)) {
          duaMap.set(key, { id: key, title: key, entries: [] });
        }
        duaMap.get(key).entries.push({
          label: r.field1.trim(),
          arabic: r.field2.trim(),
          translation: r.field3.trim(),
          reference: r.field4.trim(),
          verified,
        });
      } else if (section === 'sunnah30') {
        sunnah30.push({
          day: parseIntField(key, `row ${i + 2} key`),
          item: r.field1.trim(),
          verified,
        });
      } else if (section === 'behnonAlternatives') {
        behnonAlternatives.push({
          title: r.field1.trim(),
          detail: r.field2.trim(),
          verified,
        });
      } else if (section === 'sunnahRoze') {
        sunnahRoze.push({
          name: r.field1.trim(),
          slots: parseIntField(r.field2 || '1', `row ${i + 2} slots`),
          note: r.field3.trim(),
          verified,
        });
      } else if (section === 'religiousPlaceholders') {
        if (key === 'laylatulQadrDua') {
          placeholders[key] = {
            arabic: r.field1.trim(),
            translation: r.field2.trim(),
            reference: r.field3.trim(),
            verified,
          };
        } else {
          placeholders[key] = { text: r.field1.trim(), verified };
        }
      } else {
        throw new Error(
          `Unknown ramadan-planner section "${section}" at row ${i + 2}.`,
        );
      }
    });

    if (dailyLessons.length > 0)
      base.dailyLessons = dailyLessons.sort((a, b) => a.day - b.day);
    if (sunnah30.length > 0)
      base.sunnah30 = sunnah30.sort((a, b) => a.day - b.day);
    if (behnonAlternatives.length > 0)
      base.behnonAlternatives = behnonAlternatives;
    if (sunnahRoze.length > 0) base.sunnahRoze = sunnahRoze;
    const populatedDuaCats = [...duaMap.values()].filter(
      (cat) => cat.entries.length > 0,
    );
    if (populatedDuaCats.length > 0) base.duaCategories = populatedDuaCats;
    base.religiousPlaceholders = placeholders;
    return base;
  }

  if (target === 'tahajjud-planner') {
    const base = structuredClone(existingJson);
    const steps = [];
    const duas = [];
    records.forEach((r, i) => {
      const section = r.section.trim();
      const verified = parseVerifiedFlag(r.verified, `row ${i + 2}`);
      if (section === 'sunnatTareeqaSteps') {
        steps.push({
          phase: r.field1.trim(),
          title: r.field2.trim(),
          detail: r.field3.trim(),
          verified,
        });
      } else if (section === 'makhsoosDuas') {
        duas.push({
          title: r.field1.trim(),
          arabic: r.field2.trim(),
          transliteration: r.field3.trim(),
          translation: r.field4.trim(),
          reference: r.key.trim(),
          verified,
        });
      } else {
        throw new Error(
          `Unknown tahajjud-planner section "${section}" at row ${i + 2}.`,
        );
      }
    });
    if (steps.length > 0) base.sunnatTareeqaSteps = steps;
    if (duas.length > 0) base.makhsoosDuas = duas;
    return base;
  }

  throw new Error(`Unsupported target: ${target}`);
}

function countVerifiedDeep(node, counts = { total: 0, verified: 0 }) {
  if (Array.isArray(node)) {
    for (const item of node) countVerifiedDeep(item, counts);
  } else if (node && typeof node === 'object') {
    if (
      Object.prototype.hasOwnProperty.call(node, 'verified') &&
      typeof node.verified === 'boolean'
    ) {
      counts.total += 1;
      if (node.verified) counts.verified += 1;
    }
    for (const v of Object.values(node)) countVerifiedDeep(v, counts);
  }
  return counts;
}

function exportTemplates() {
  mkdirSync(TEMPLATES_DIR, { recursive: true });
  for (const [target, headers] of Object.entries(TARGET_HEADERS)) {
    const srcPath = resolve(CONTENT_DIR, `${target}.json`);
    const data = JSON.parse(readFileSync(srcPath, 'utf8'));
    let rows = [];

    if (target === 'duas') {
      rows = data.map((d) => ({
        ...d,
        tags: (d.tags ?? []).join('|'),
        verified: String(d.verified),
      }));
    } else if (
      target === 'lessons-30' ||
      target === 'sunnah-30' ||
      target === 'daily-reminders' ||
      target === 'names-99' ||
      target === 'seerah' ||
      target === 'prophets'
    ) {
      rows = data.map((d) => ({ ...d, verified: String(d.verified) }));
    } else if (target === 'ramadan-planner') {
      for (const l of data.dailyLessons ?? []) {
        rows.push({
          section: 'dailyLessons',
          key: l.day,
          field1: l.theme,
          field2: l.prompt,
          field3: '',
          field4: '',
          verified: String(l.verified),
        });
      }
      for (const cat of data.duaCategories ?? []) {
        for (const e of cat.entries ?? []) {
          rows.push({
            section: 'duaCategories',
            key: cat.id,
            field1: e.label,
            field2: e.arabic,
            field3: e.translation,
            field4: e.reference,
            verified: String(e.verified),
          });
        }
      }
      for (const s of data.sunnah30 ?? []) {
        rows.push({
          section: 'sunnah30',
          key: s.day,
          field1: s.item,
          field2: '',
          field3: '',
          field4: '',
          verified: String(s.verified),
        });
      }
      for (const b of data.behnonAlternatives ?? []) {
        rows.push({
          section: 'behnonAlternatives',
          key: '',
          field1: b.title,
          field2: b.detail,
          field3: '',
          field4: '',
          verified: String(b.verified),
        });
      }
      for (const r of data.sunnahRoze ?? []) {
        rows.push({
          section: 'sunnahRoze',
          key: '',
          field1: r.name,
          field2: r.slots,
          field3: r.note,
          field4: '',
          verified: String(r.verified),
        });
      }
      for (const [key, val] of Object.entries(
        data.religiousPlaceholders ?? {},
      )) {
        if (key === 'laylatulQadrDua') {
          rows.push({
            section: 'religiousPlaceholders',
            key,
            field1: val.arabic,
            field2: val.translation,
            field3: val.reference,
            field4: '',
            verified: String(val.verified),
          });
        } else {
          rows.push({
            section: 'religiousPlaceholders',
            key,
            field1: val.text,
            field2: '',
            field3: '',
            field4: '',
            verified: String(val.verified),
          });
        }
      }
    } else if (target === 'tahajjud-planner') {
      for (const s of data.sunnatTareeqaSteps ?? []) {
        rows.push({
          section: 'sunnatTareeqaSteps',
          key: s.phase,
          field1: s.phase,
          field2: s.title,
          field3: s.detail,
          field4: '',
          verified: String(s.verified),
        });
      }
      for (const d of data.makhsoosDuas ?? []) {
        rows.push({
          section: 'makhsoosDuas',
          key: d.reference,
          field1: d.title,
          field2: d.arabic,
          field3: d.transliteration,
          field4: d.translation,
          verified: String(d.verified),
        });
      }
    }

    const outPath = resolve(TEMPLATES_DIR, `${target}.csv`);
    writeFileSync(outPath, serializeCsv(headers, rows), 'utf8');
    console.log(
      `Exported template: docs/content-templates/${target}.csv (${rows.length} rows)`,
    );
  }
}

function runCli() {
  const args = process.argv.slice(2);
  if (args.includes('--export-templates')) {
    exportTemplates();
    return;
  }

  const targetIdx = args.indexOf('--target');
  const fileIdx = args.indexOf('--file');
  const dryRun = args.includes('--dry-run');

  if (
    targetIdx === -1 ||
    !args[targetIdx + 1] ||
    fileIdx === -1 ||
    !args[fileIdx + 1]
  ) {
    console.error(
      'Usage:\n  node scripts/import-content-csv.mjs --target <name> --file <path.csv> [--dry-run]\n  node scripts/import-content-csv.mjs --export-templates\n\nTargets: ' +
        Object.keys(TARGET_HEADERS).join(', '),
    );
    process.exit(1);
  }

  const target = args[targetIdx + 1];
  const csvPath = resolve(process.cwd(), args[fileIdx + 1]);
  const outPath = resolve(CONTENT_DIR, `${target}.json`);

  if (!TARGET_HEADERS[target]) {
    console.error(`Unknown target "${target}".`);
    process.exit(1);
  }
  if (!existsSync(csvPath)) {
    console.error(`CSV file not found: ${csvPath}`);
    process.exit(1);
  }

  const existingJson = existsSync(outPath)
    ? JSON.parse(readFileSync(outPath, 'utf8'))
    : undefined;
  const csvRaw = readFileSync(csvPath, 'utf8');
  const { headers, records } = parseCsv(csvRaw);
  const nextJson = convertRowsToTarget(target, headers, records, existingJson);

  const beforeCounts = existingJson
    ? countVerifiedDeep(existingJson)
    : { total: 0, verified: 0 };
  const afterCounts = countVerifiedDeep(nextJson);

  console.log(
    `Target: ${target}\nRows parsed: ${records.length}\nVerified before: ${beforeCounts.verified}/${beforeCounts.total}\nVerified after:  ${afterCounts.verified}/${afterCounts.total}`,
  );

  if (dryRun) {
    console.log('Dry-run complete — no files written.');
    return;
  }

  writeFileSync(outPath, `${JSON.stringify(nextJson, null, 2)}\n`, 'utf8');
  console.log(`Updated data/content/${target}.json`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  runCli();
}
