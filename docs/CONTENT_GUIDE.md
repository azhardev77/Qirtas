# Qirtas Content Authoring & Verification Guide

Yeh guide `@Propheticechoes` aur project maintainer (Azhar) ke liye hai taake Islamic content — du'as, 30 lessons, 30 sunnahs, daily reminders, 99 Names, Seerah, Prophets' stories, aur dono PDF planners — bina JSON syntax tode Excel ya Google Sheets ke zariye safely update kiya ja sake.

## 1. Starter CSV Templates (`docs/content-templates/`)

Every editable dataset has a ready-to-fill UTF-8 CSV template matching its exact schema:

- `docs/content-templates/duas.csv` (`tags` pipe-separated `a|b|c`; valid `category`: `morning_evening`, `travel`, `food`, `hardship`, `ramadan`, `general`)
- `docs/content-templates/lessons-30.csv` (exactly 30 rows, `day` 1..30)
- `docs/content-templates/sunnah-30.csv` (exactly 30 rows, `day` 1..30)
- `docs/content-templates/daily-reminders.csv` (exactly 30 rows, `day` 1..30)
- `docs/content-templates/names-99.csv` (exactly 99 rows, `number` 1..99)
- `docs/content-templates/seerah.csv` (ordered milestones)
- `docs/content-templates/prophets.csv` (ordered story cards)
- `docs/content-templates/ramadan-planner.csv` (multi-section sheet for the clickable Ramadan PDF)
- `docs/content-templates/tahajjud-planner.csv` (multi-section sheet for the separate Tahajjud PDF)

## 2. How `@Propheticechoes` Should Edit Templates

1. Template file Google Sheets ya Excel mein open karein (**UTF-8** import/export select karein taake Arabic text kharab na ho).
2. `id`, `day`, `number`, `section`, aur `key` columns ko rename/delete na karein.
3. Placeholder text (`[Pending review by @Propheticechoes]`, `[Verified Arabic...]`, etc.) ko authentic primary-source text, accurate translation/meaning, aur primary reference ke saath replace karein.
4. Jab koi row scholar/source ke saath mukammal check ho jaaye, **tabhi** `verified` column ko `true` set karein. Agar abhi review pending hai to `false` hi rehne dein.
5. Sheet ko **CSV (UTF-8, comma-delimited)** format mein export karke Azhar ko bhej dein. Multiline text aur commas Excel/Sheets khud quotes mein wrap kar dega — importer RFC-4180 quotes aur Arabic UTF-8 cleanly handle karta hai.

> **Important:** `guides.json` (`/ramadan/rescue`, `/ramadan/sisters`, `/guides/salah`, `/guides/itikaf`, `/guides/sunnah-fasts`) abhi seedha JSON ke taur par maintained hai jab tak fiqh wording verify hoti hai.

## 3. How Azhar Imports Reviewed CSVs

### Step 1 — Dry-Run Validation (No files modified)

```bash
node scripts/import-content-csv.mjs --target duas --file path/to/duas-reviewed.csv --dry-run
```

Yeh command headers, integers, Zod schema, aur `verified` flags validate karke `Verified before / after` summary print karta hai.

### Step 2 — Apply Import

```bash
node scripts/import-content-csv.mjs --target duas --file path/to/duas-reviewed.csv
```

Valid target names: `duas`, `lessons-30`, `sunnah-30`, `daily-reminders`, `names-99`, `seerah`, `prophets`, `ramadan-planner`, `tahajjud-planner`.

### Step 3 — Check Verification Gate

```bash
pnpm content:status
```

Pre-launch strict gate (fails with exit code `1` if ANY entry is still `verified: false`):

```bash
node scripts/content-status.mjs --require-verified
```

### Step 4 — Regenerate BOTH Clickable PDFs & Cover PNGs

Whenever `ramadan-planner.json` or `tahajjud-planner.json` changes, regenerate both PDFs and cover thumbnails:

```bash
node scripts/generate-pdfs.mjs
```

### Step 5 — Re-seed Both PDF Posts Locally

```bash
node scripts/seed-generated-posts.mjs
```

Yeh dono clickable PDFs (`Qirtas_Ramadan_Planner_2026-2027.pdf` aur `Qirtas_Tahajjud_Planner.pdf`) + unke PNG covers ko `.local-storage/posts/YYYY/MM/DD/` (IST date) mein copy karke `public.planner_posts` mein idempotently upsert kar deta hai.

### Step 6 — Sanity Check Before Commit

```bash
pnpm test
pnpm typecheck
pnpm lint
```

## 4. Attribution & Sadaqah Jariyah Notice

Every page and generated PDF keeps:

- **Credit:** `Written by @Propheticechoes`
- **Notice:** `Free hai, sadaqah jariyah ki niyyat se. Share karein, lekin apne naam se na bechein.`
