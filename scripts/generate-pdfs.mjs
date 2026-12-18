import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { z } from 'zod';

const REPO_ROOT = process.cwd();
const CONTENT_DIR = resolve(REPO_ROOT, 'data/content');
const OUTPUT_DIR = resolve(REPO_ROOT, '.local-storage/generated');
const MAX_PDF_BYTES = 36_700_160; // 35 MB
const MIN_PDF_BYTES = 20_480; // 20 KB
const MIN_INTERNAL_LINKS = 21; // strictly > 20

const verifiedEntrySchema = z.object({
  verified: z.boolean(),
});

const ramadanSchema = z.object({
  meta: z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    subtitle: z.string().min(1),
    edition: z.string().min(1),
    authorCredit: z.literal('Written by @Propheticechoes'),
    notice: z.literal(
      'Free hai, sadaqah jariyah ki niyyat se. Share karein, lekin apne naam se na bechein.',
    ),
    outputFilename: z.string().endsWith('.pdf'),
    coverFilename: z.string().endsWith('.png'),
  }),
  reviewNote: z.string().min(1),
  dailyLessons: z
    .array(
      verifiedEntrySchema.extend({
        day: z.number().int().min(1).max(30),
        theme: z.string().min(1),
        prompt: z.string().min(1),
      }),
    )
    .length(30),
  duaCategories: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      entries: z.array(
        verifiedEntrySchema.extend({
          label: z.string().min(1),
          arabic: z.string().min(1),
          translation: z.string().min(1),
          reference: z.string().min(1),
        }),
      ),
    }),
  ),
  sunnah30: z
    .array(
      verifiedEntrySchema.extend({
        day: z.number().int().min(1).max(30),
        item: z.string().min(1),
      }),
    )
    .length(30),
  behnonAlternatives: z.array(
    verifiedEntrySchema.extend({
      title: z.string().min(1),
      detail: z.string().min(1),
    }),
  ),
  shortSurahs: z.array(z.string().min(1)).min(10),
  itikafChecklist: z.array(z.string().min(1)).min(4),
  sunnahRoze: z.array(
    verifiedEntrySchema.extend({
      name: z.string().min(1),
      slots: z.number().int().positive(),
      note: z.string().min(1),
    }),
  ),
  religiousPlaceholders: z.object({
    laylatulQadrDua: verifiedEntrySchema.extend({
      arabic: z.string().min(1),
      translation: z.string().min(1),
      reference: z.string().min(1),
    }),
    dailyAyatHadithNote: verifiedEntrySchema.extend({
      text: z.string().min(1),
    }),
    namesOfAllahNote: verifiedEntrySchema.extend({ text: z.string().min(1) }),
    seerahTimelineNote: verifiedEntrySchema.extend({ text: z.string().min(1) }),
    prophetsStoriesNote: verifiedEntrySchema.extend({
      text: z.string().min(1),
    }),
  }),
});

const tahajjudSchema = z.object({
  meta: z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    subtitle: z.string().min(1),
    edition: z.string().min(1),
    authorCredit: z.literal('Written by @Propheticechoes'),
    notice: z.literal(
      'Free hai, sadaqah jariyah ki niyyat se. Share karein, lekin apne naam se na bechein.',
    ),
    outputFilename: z.string().endsWith('.pdf'),
    coverFilename: z.string().endsWith('.png'),
  }),
  reviewNote: z.string().min(1),
  sunnatTareeqaSteps: z.array(
    verifiedEntrySchema.extend({
      phase: z.string().min(1),
      title: z.string().min(1),
      detail: z.string().min(1),
    }),
  ),
  makhsoosDuas: z.array(
    verifiedEntrySchema.extend({
      title: z.string().min(1),
      arabic: z.string().min(1),
      transliteration: z.string(),
      translation: z.string().min(1),
      reference: z.string().min(1),
    }),
  ),
  reflectionPrompts: z.array(
    z.object({
      night: z.number().int().positive(),
      prompt: z.string().min(1),
    }),
  ),
});

function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function unverifiedBadge(verified) {
  return verified ? '' : '<span class="pending-badge">Pending review</span>';
}

function lines(count = 4) {
  return Array.from({ length: count }, () => '<div class="line"></div>').join(
    '',
  );
}

function baseStyles(accentHex, coverBgCss) {
  return `
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #1F2421; background: #FBF8F1; }
    a { color: inherit; text-decoration: none; }
    .page {
      width: 210mm;
      height: 297mm;
      padding: 13mm 14mm 12mm;
      page-break-after: always;
      position: relative;
      background: #FBF8F1;
      overflow: hidden;
    }
    .page:last-child { page-break-after: auto; }
    .cover {
      background: ${coverBgCss};
      color: #F5F2EB;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 20mm 18mm;
    }
    .cover-ring {
      position: absolute;
      right: -35mm;
      top: -35mm;
      width: 120mm;
      height: 120mm;
      border-radius: 999px;
      border: 1px solid rgba(226, 194, 117, 0.25);
    }
    .cover-ring-2 {
      position: absolute;
      left: -40mm;
      bottom: -40mm;
      width: 130mm;
      height: 130mm;
      border-radius: 999px;
      border: 1px solid rgba(245, 158, 11, 0.18);
    }
    .cover-badge {
      display: inline-block;
      border: 1px solid rgba(245, 158, 11, 0.55);
      background: rgba(20, 16, 12, 0.45);
      color: #F5D594;
      font-size: 9pt;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      padding: 6px 14px;
      border-radius: 999px;
    }
    .cover h1 {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: 38pt;
      line-height: 1.08;
      margin: 18px 0 12px;
      font-weight: 600;
      color: #FBF8F1;
    }
    .cover-sub {
      font-size: 13pt;
      color: #D9D2C5;
      max-width: 145mm;
      line-height: 1.45;
    }
    .cover-btn {
      display: inline-block;
      margin-top: 28px;
      background: ${accentHex};
      color: #14100C;
      font-weight: 700;
      font-size: 11pt;
      padding: 11px 24px;
      border-radius: 999px;
    }
    .cover-footer {
      border-top: 1px solid rgba(255,255,255,0.18);
      padding-top: 14px;
      font-size: 9.5pt;
      color: #E2DCD0;
      line-height: 1.5;
    }
    .nav-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding-bottom: 7px;
      margin-bottom: 10px;
      border-bottom: 1px solid #D8CEB8;
      font-size: 7.5pt;
    }
    .nav-tab {
      display: inline-block;
      padding: 3.5px 8px;
      border-radius: 999px;
      border: 1px solid #CFC3AA;
      background: #F4EFE3;
      color: #20312A;
      font-weight: 600;
    }
    .nav-tab.primary {
      background: #0F382C;
      border-color: #0F382C;
      color: #F5F2EB;
    }
    .page-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 2px solid ${accentHex};
      padding-bottom: 5px;
      margin-bottom: 12px;
    }
    .page-head h2 {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: 20pt;
      margin: 0;
      color: #142B22;
    }
    .page-tag {
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #6B6254;
      font-weight: 700;
    }
    .hub-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 10px;
    }
    .hub-tile {
      display: block;
      border: 1px solid #CFC3AA;
      background: #FFFFFF;
      border-radius: 10px;
      padding: 9px 10px;
    }
    .hub-tile strong { display: block; font-size: 9pt; color: #142B22; }
    .hub-tile span { display: block; font-size: 7.2pt; color: #6B6254; margin-top: 2px; }
    .card {
      border: 1px solid #D8CEB8;
      background: #FFFFFF;
      border-radius: 10px;
      padding: 10px 12px;
      margin-bottom: 9px;
    }
    .card h3 { margin: 0 0 5px; font-size: 10.5pt; color: #142B22; }
    .card p { margin: 3px 0; font-size: 8.8pt; line-height: 1.45; color: #3D423E; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; }
    .grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .grid-6 { display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px; }
    .check-row {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 4px 0;
      border-bottom: 1px dashed #E5DCCB;
      font-size: 8.8pt;
    }
    .check-box {
      width: 11px;
      height: 11px;
      border: 1.4px solid #0F382C;
      border-radius: 2px;
      flex-shrink: 0;
      display: inline-block;
    }
    .line {
      height: 7mm;
      border-bottom: 1px solid #DED5C3;
    }
    .mini-box {
      border: 1px solid #D4C8B1;
      border-radius: 7px;
      background: #FFFFFF;
      padding: 6px 7px;
      font-size: 8pt;
    }
    .pending-badge {
      display: inline-block;
      margin-left: 6px;
      font-size: 6.8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 1.5px 6px;
      border-radius: 999px;
      background: #FEF3C7;
      border: 1px solid #D97706;
      color: #78350F;
      vertical-align: middle;
    }
    .review-banner {
      border: 1px solid #D97706;
      background: #FFFBEB;
      color: #78350F;
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 8pt;
      line-height: 1.4;
      margin-bottom: 10px;
    }
    .arabic-slot {
      font-size: 9pt;
      font-style: italic;
      color: #5C4B32;
      background: #F7F2E7;
      border: 1px dashed #C7B99F;
      border-radius: 6px;
      padding: 6px 9px;
      margin: 5px 0;
    }
    .day-pill {
      display: inline-block;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid #CFC3AA;
      background: #FFFFFF;
      font-size: 7.5pt;
      font-weight: 600;
      text-align: center;
      color: #142B22;
    }
    table.tbl { width: 100%; border-collapse: collapse; font-size: 8.2pt; }
    table.tbl th, table.tbl td { border: 1px solid #D8CEB8; padding: 5px 6px; text-align: left; }
    table.tbl th { background: #EFE8D9; color: #142B22; font-weight: 700; }
    .page-footer {
      position: absolute;
      left: 14mm;
      right: 14mm;
      bottom: 6mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 7pt;
      color: #6B6254;
      border-top: 1px solid #E5DCCB;
      padding-top: 4px;
    }
  `;
}

function ramadanNavBar() {
  return `
    <div class="nav-bar">
      <a class="nav-tab primary" href="#hub">Hub</a>
      <a class="nav-tab" href="#prayer">Prayer</a>
      <a class="nav-tab" href="#quran">Qur'an</a>
      <a class="nav-tab" href="#day-1">Days 1–30</a>
      <a class="nav-tab" href="#qadr">Last 10</a>
      <a class="nav-tab" href="#duas">Du'as</a>
      <a class="nav-tab" href="#suhoor">Suhoor/Iftar</a>
      <a class="nav-tab" href="#sadaqah">Sadaqah</a>
      <a class="nav-tab" href="#rescue">Rescue</a>
      <a class="nav-tab" href="#behnon">Behnon</a>
      <a class="nav-tab" href="#credits">Credits</a>
    </div>
  `;
}

function ramadanFooter(label, authorCredit) {
  return `
    <div class="page-footer">
      <span>${esc(authorCredit)} • Free Sadaqah Jariyah Edition</span>
      <span><a href="#hub">${esc(label)} • Back to Hub ↑</a></span>
    </div>
  `;
}

function buildRamadanHtml(data) {
  const { meta } = data;
  const hubTiles = [
    ['#prayer', 'Prayer Checklist', '5 Fard + Taraweeh'],
    ['#quran', "Qur'an 30-Juz Tracker", 'Goal & completion grid'],
    ['#day-1', '30 Din ke Lessons', 'Daily reflection spreads'],
    ['#qadr', 'Laylat al-Qadr', 'Aakhri 10 raatein'],
    ['#duas', "Du'as & Dhikr", 'Subah/shaam, safar, khana, musibat'],
    ['#suhoor', 'Suhoor & Iftar Plan', 'Balanced meal & prep'],
    ['#sadaqah', 'Sadaqah Tracker', 'Giving & kindness log'],
    ['#rescue', 'Ramadan Rescue Page', 'When the day slips'],
    ['#behnon', 'Behnon ke liye Page', 'Respectful alternatives'],
    ['#study-work', 'Study / Work Day', 'Exams & job balance'],
    ['#eid', 'Eid & Post-Ramadan', 'Tayyari & routine'],
    ['#hifz', 'Short Surah Hifz', 'Revision grid'],
    ['#sunnah30', '30 Days 30 Sunnah', 'Daily to-do tracker'],
    ['#shukr', 'Gratitude (Shukr)', 'Daily thankfulness'],
    ['#tawbah', 'Tawbah & Muhasabah', 'Quiet self-reflection'],
    ['#itikaf', 'Itikaf Guide', 'Niyyah, aadab, checklist'],
    ['#sunnah-roze', 'Sunnah Roze Tracker', 'Shawwal, Arafah, Ashura, Mon–Thu'],
    ['#salah-guide', 'Salah & Khushu Guide', 'Structure & focus'],
    ['#reference-index', 'Daily Ayat / 99 Names', 'Seerah & Prophets index'],
    ['#credits', 'Credits & Notice', 'Sadaqah jariyah terms'],
  ];

  const dailyPages = data.dailyLessons
    .map((entry) => {
      const prevHref = entry.day > 1 ? `#day-${entry.day - 1}` : '#quran';
      const nextHref = entry.day < 30 ? `#day-${entry.day + 1}` : '#qadr';
      return `
      <section id="day-${entry.day}" class="page">
        ${ramadanNavBar()}
        <div class="page-head">
          <h2>Day ${entry.day}: ${esc(entry.theme)}</h2>
          <span class="page-tag">
            <a href="${prevHref}">← Prev</a> &nbsp;|&nbsp; <a href="${nextHref}">Next →</a>
          </span>
        </div>
        <div class="card">
          <h3>Chhota Sabaq &amp; Reflection Prompt</h3>
          <p>${esc(entry.prompt)}</p>
          <p class="page-tag" style="margin-top:6px;">Daily Ayat / Hadith Slot — pending verified source</p>
          <div class="arabic-slot">[Verified Arabic/text pending review by @Propheticechoes]</div>
        </div>
        <div class="grid-2">
          <div class="card">
            <h3>5 Fard Namazen &amp; Taraweeh</h3>
            <div class="check-row"><span class="check-box"></span> Fajr (Sunnah + Fard)</div>
            <div class="check-row"><span class="check-box"></span> Dhuhr</div>
            <div class="check-row"><span class="check-box"></span> Asr</div>
            <div class="check-row"><span class="check-box"></span> Maghrib</div>
            <div class="check-row"><span class="check-box"></span> Isha</div>
            <div class="check-row"><span class="check-box"></span> Taraweeh / Night Prayer</div>
          </div>
          <div class="card">
            <h3>Daily Qur'an &amp; Fasting</h3>
            <div class="check-row"><span class="check-box"></span> Fast kept / alternative worship logged</div>
            <div class="check-row"><span class="check-box"></span> Suhoor completed</div>
            <div class="check-row"><span class="check-box"></span> Iftar du'a &amp; prompt break</div>
            <div class="check-row"><span class="check-box"></span> Qur'an reading (Juz / pages): ________</div>
            <div class="check-row"><span class="check-box"></span> Morning &amp; evening remembrance</div>
            <div class="check-row"><span class="check-box"></span> One small act of kindness / sadaqah</div>
          </div>
        </div>
        <div class="card">
          <h3>Today's Intentions &amp; Du'as</h3>
          ${lines(6)}
        </div>
        <div class="card">
          <h3>Evening Shukr &amp; Reset Note</h3>
          ${lines(5)}
        </div>
        ${ramadanFooter(`Day ${entry.day} / 30`, meta.authorCredit)}
      </section>`;
    })
    .join('\n');

  const dayJumpGrid = Array.from({ length: 30 }, (_, i) => {
    const d = i + 1;
    return `<a class="day-pill" href="#day-${d}">Day ${d}</a>`;
  }).join('');

  const duaCards = data.duaCategories
    .map(
      (cat) => `
      <div class="card">
        <h3>${esc(cat.title)}</h3>
        ${cat.entries
          .map(
            (e) => `
          <div style="margin-bottom:7px;">
            <p><strong>${esc(e.label)}</strong>${unverifiedBadge(e.verified)}</p>
            <div class="arabic-slot">${esc(e.arabic)}</div>
            <p style="font-size:8pt;">${esc(e.translation)} — <em>${esc(e.reference)}</em></p>
          </div>`,
          )
          .join('')}
      </div>`,
    )
    .join('');

  const sunnahRows = data.sunnah30
    .map(
      (s) =>
        `<div class="mini-box"><span class="check-box" style="margin-right:4px;vertical-align:middle;"></span><strong>${s.day}.</strong> ${esc(s.item)}</div>`,
    )
    .join('');

  return `<!doctype html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${esc(meta.title)}</title>
    <style>${baseStyles('#F59E0B', 'linear-gradient(155deg, #0B2B22 0%, #0F382C 55%, #1E241C 100%)')}</style>
  </head>
  <body>
    <section id="cover" class="page cover">
      <div class="cover-ring"></div>
      <div class="cover-ring-2"></div>
      <div>
        <span class="cover-badge">Free Hyperlinked Digital Planner</span>
        <h1>${esc(meta.title)}</h1>
        <p class="cover-sub">${esc(meta.subtitle)}<br/>${esc(meta.edition)}</p>
        <a class="cover-btn" href="#hub">Open Master Navigation Hub →</a>
      </div>
      <div class="cover-footer">
        <strong>${esc(meta.authorCredit)}</strong><br/>
        ${esc(meta.notice)}
      </div>
    </section>

    <section id="hub" class="page">
      ${ramadanNavBar()}
      <div class="page-head">
        <h2>Master Navigation Hub</h2>
        <span class="page-tag">Tap any card to jump</span>
      </div>
      <div class="review-banner">${esc(data.reviewNote)}</div>
      <div class="hub-grid">
        ${hubTiles
          .map(
            ([href, title, desc]) =>
              `<a class="hub-tile" href="${href}"><strong>${esc(title)}</strong><span>${esc(desc)}</span></a>`,
          )
          .join('')}
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Quick Jump: 30 Daily Pages</h3>
        <div class="grid-6" style="margin-top:6px;">${dayJumpGrid}</div>
      </div>
      ${ramadanFooter('Master Hub', meta.authorCredit)}
    </section>

    <section id="prayer" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Prayer Checklist (5 Fard + Taraweeh)</h2><span class="page-tag">30-Day Grid</span></div>
      <table class="tbl">
        <thead><tr><th>Day</th><th>Fajr</th><th>Dhuhr</th><th>Asr</th><th>Maghrib</th><th>Isha</th><th>Taraweeh</th><th>Adhkar</th></tr></thead>
        <tbody>
          ${Array.from({ length: 30 }, (_, i) => `<tr><td><a href="#day-${i + 1}"><strong>Day ${i + 1}</strong></a></td><td>☐</td><td>☐</td><td>☐</td><td>☐</td><td>☐</td><td>☐</td><td>☐</td></tr>`).join('')}
        </tbody>
      </table>
      ${ramadanFooter('Prayer Checklist', meta.authorCredit)}
    </section>

    <section id="quran" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Qur'an 30-Juz Tracker &amp; Goal</h2><span class="page-tag">Khatam Planner</span></div>
      <div class="card">
        <h3>My Personal Goal</h3>
        <div class="grid-3">
          <div class="mini-box">☐ 1 Juz / day (30 days)</div>
          <div class="mini-box">☐ Half Juz / day (15 Juz)</div>
          <div class="mini-box">☐ Pages / day: ______</div>
        </div>
      </div>
      <div class="grid-5" style="margin-top:10px;">
        ${Array.from({ length: 30 }, (_, i) => `<div class="mini-box" style="text-align:center;padding:10px 4px;"><strong>Juz ${i + 1}</strong><div style="margin-top:5px;">☐ Read</div><div style="margin-top:2px;font-size:6.8pt;color:#6B6254;">Date: _____</div></div>`).join('')}
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Favorite Verses &amp; Reflections</h3>
        ${lines(6)}
      </div>
      ${ramadanFooter("Qur'an Tracker", meta.authorCredit)}
    </section>

    ${dailyPages}

    <section id="qadr" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Laylat al-Qadr &amp; Aakhri 10 Raatein</h2><span class="page-tag">Nights 21–30</span></div>
      <div class="card">
        <h3>Featured Laylat al-Qadr Du'a Slot${unverifiedBadge(data.religiousPlaceholders.laylatulQadrDua.verified)}</h3>
        <div class="arabic-slot">${esc(data.religiousPlaceholders.laylatulQadrDua.arabic)}</div>
        <p>${esc(data.religiousPlaceholders.laylatulQadrDua.translation)} — <em>${esc(data.religiousPlaceholders.laylatulQadrDua.reference)}</em></p>
      </div>
      <table class="tbl">
        <thead><tr><th>Night</th><th>Odd?</th><th>Qur'an</th><th>Du'a</th><th>Charity</th><th>Quiet Reflection</th></tr></thead>
        <tbody>
          ${Array.from({ length: 10 }, (_, idx) => {
            const night = 21 + idx;
            return `<tr><td><a href="#day-${night}"><strong>Night ${night}</strong></a></td><td>${night % 2 === 1 ? '★ Odd' : '—'}</td><td>☐</td><td>☐</td><td>☐</td><td></td></tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="card" style="margin-top:10px;">
        <h3>My Core Du'as for the Last Ten Nights</h3>
        ${lines(8)}
      </div>
      ${ramadanFooter('Last Ten Nights', meta.authorCredit)}
    </section>

    <section id="duas" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Du'as &amp; Dhikr Categories</h2><span class="page-tag">Editable Verified Slots</span></div>
      <div class="review-banner">All Arabic quotations and source citations below are intentionally held as pending-review placeholders until verified by @Propheticechoes.</div>
      ${duaCards}
      ${ramadanFooter("Du'as & Dhikr", meta.authorCredit)}
    </section>

    <section id="suhoor" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Suhoor &amp; Iftar Plan</h2><span class="page-tag">Nourishment &amp; Prep</span></div>
      <div class="grid-2">
        <div class="card"><h3>Suhoor Prep Ideas</h3>${lines(8)}</div>
        <div class="card"><h3>Simple Iftar Menu Notes</h3>${lines(8)}</div>
      </div>
      <div class="card">
        <h3>Weekly Hydration &amp; Kitchen Checklist</h3>
        <div class="check-row"><span class="check-box"></span> Water bottle ready before Maghrib</div>
        <div class="check-row"><span class="check-box"></span> Prep dates &amp; simple protein ahead</div>
        <div class="check-row"><span class="check-box"></span> Avoid heavy fried meals on busy study/work days</div>
        <div class="check-row"><span class="check-box"></span> Share extra portion with neighbor or family</div>
      </div>
      ${ramadanFooter('Suhoor & Iftar', meta.authorCredit)}
    </section>

    <section id="sadaqah" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Giving &amp; Sadaqah Tracker</h2><span class="page-tag">Discreet Generosity</span></div>
      <table class="tbl">
        <thead><tr><th>Date</th><th>Kindness / Charity</th><th>Category</th><th>Done</th></tr></thead>
        <tbody>
          ${Array.from({ length: 18 }, () => '<tr><td style="height:24px;"></td><td></td><td></td><td>☐</td></tr>').join('')}
        </tbody>
      </table>
      <div class="card" style="margin-top:10px;"><h3>Zakat Calculation Reminder &amp; Obligations</h3>${lines(4)}</div>
      ${ramadanFooter('Sadaqah Tracker', meta.authorCredit)}
    </section>

    <section id="rescue" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Ramadan Rescue Page</h2><span class="page-tag">Jab Din Plan Se Nahi Chalta</span></div>
      <div class="card">
        <h3>10-Minute Minimum Viable Reset</h3>
        <div class="check-row"><span class="check-box"></span> Pause guilt — restart from the very next prayer</div>
        <div class="check-row"><span class="check-box"></span> Pray the next Fard calmly on time</div>
        <div class="check-row"><span class="check-box"></span> Read 1 single page of Qur'an (or listen for 5 min)</div>
        <div class="check-row"><span class="check-box"></span> Say 2 minutes of quiet istighfar and gratitude</div>
        <div class="check-row"><span class="check-box"></span> Drink water, sleep earlier tonight, simplify tomorrow</div>
      </div>
      <div class="card"><h3>What Interrupted Today? (No Judgment)</h3>${lines(6)}</div>
      <div class="card"><h3>One Gentle Step for Tonight / Tomorrow</h3>${lines(6)}</div>
      ${ramadanFooter('Rescue Page', meta.authorCredit)}
    </section>

    <section id="behnon" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Behnon ke liye Page</h2><span class="page-tag">Respectful Worship Alternatives</span></div>
      <p style="font-size:9pt;line-height:1.5;color:#3D423E;">Jab roza ya namaz nahi hoti, tab bhi dil ki ibadat, dhikr, du'a aur khidmat se Ramadan ki barakah qayam rakhne ke liye sukoon-bharay raste.</p>
      <div class="grid-2" style="margin-top:10px;">
        ${data.behnonAlternatives.map((b) => `<div class="card"><h3>${esc(b.title)}</h3><p>${esc(b.detail)}</p></div>`).join('')}
      </div>
      <div class="card"><h3>Missed Fasts Log (To Make Up Calmly Later)</h3>${lines(6)}</div>
      ${ramadanFooter('Behnon Page', meta.authorCredit)}
    </section>

    <section id="study-work" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Study / Work Day Balance</h2><span class="page-tag">Exams &amp; Job Schedule</span></div>
      <div class="grid-2">
        <div class="card"><h3>Time-Block Template</h3>
          ${['Pre-Fajr (Suhoor & Worship)', 'Morning Focus Block', 'Midday Reset / Qaylulah', 'Afternoon Work / Revision', "Pre-Iftar Du'a Window", 'Evening & Rest Block'].map((slot) => `<div class="check-row"><strong>${esc(slot)}:</strong></div>`).join('')}
        </div>
        <div class="card"><h3>Top 3 Non-Negotiable Tasks</h3>${lines(9)}</div>
      </div>
      <div class="card"><h3>Low-Energy Backup Plan</h3>${lines(6)}</div>
      ${ramadanFooter('Study / Work', meta.authorCredit)}
    </section>

    <section id="eid" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Eid ki Tayyari &amp; Post-Ramadan Routine</h2><span class="page-tag">Continuity Plan</span></div>
      <div class="card">
        <h3>Eid Preparation Checklist</h3>
        <div class="check-row"><span class="check-box"></span> Confirm Zakat al-Fitr / giving responsibility early</div>
        <div class="check-row"><span class="check-box"></span> Clothes &amp; home prep completed before the last odd night</div>
        <div class="check-row"><span class="check-box"></span> Warm greetings planned for parents, elders, and friends</div>
        <div class="check-row"><span class="check-box"></span> Thank Allah for reaching Eid in gratitude</div>
      </div>
      <div class="card"><h3>3 Small Habits I Will Keep All Year</h3>${lines(6)}</div>
      <div class="card"><h3>Shawwal &amp; Next-Month Rhythm</h3>${lines(5)}</div>
      ${ramadanFooter('Eid & Post-Ramadan', meta.authorCredit)}
    </section>

    <section id="hifz" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Short Surah Hifz &amp; Revision Grid</h2><span class="page-tag">Daily Muraja'ah</span></div>
      <table class="tbl">
        <thead><tr><th>Surah</th><th>Read</th><th>Memorized</th><th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>R5</th></tr></thead>
        <tbody>
          ${data.shortSurahs.map((s) => `<tr><td><strong>${esc(s)}</strong></td><td>☐</td><td>☐</td><td>☐</td><td>☐</td><td>☐</td><td>☐</td><td>☐</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="card" style="margin-top:10px;"><h3>Custom Surah / Ayah Targets</h3>${lines(5)}</div>
      ${ramadanFooter('Short Surah Hifz', meta.authorCredit)}
    </section>

    <section id="sunnah30" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Ramadan 30 Days • 30 Sunnah To-Do</h2><span class="page-tag">Practical Tracker</span></div>
      <div class="review-banner">General daily practice checklist — specific narration wordings should be confirmed by @Propheticechoes.</div>
      <div class="grid-3">${sunnahRows}</div>
      ${ramadanFooter('30 Sunnah Tracker', meta.authorCredit)}
    </section>

    <section id="shukr" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Gratitude (Shukr) Journal</h2><span class="page-tag">Alhamdulillah Log</span></div>
      <div class="grid-2">${Array.from({ length: 10 }, (_, i) => `<div class="card"><h3>Entry ${i + 1}</h3>${lines(3)}</div>`).join('')}</div>
      ${ramadanFooter('Shukr Journal', meta.authorCredit)}
    </section>

    <section id="tawbah" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Tawbah &amp; Self-Reflection (Muhasabah)</h2><span class="page-tag">Private Heart Check</span></div>
      <div class="card"><h3>Habits I Want to Leave Behind</h3>${lines(6)}</div>
      <div class="card"><h3>Relationships to Mend or Apologies to Offer</h3>${lines(6)}</div>
      <div class="card"><h3>Sincere Dua &amp; Renewal Notes</h3>${lines(7)}</div>
      ${ramadanFooter('Tawbah & Reflection', meta.authorCredit)}
    </section>

    <section id="itikaf" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Itikaf Guide</h2><span class="page-tag">Niyyah • Aadab • Checklist</span></div>
      <div class="review-banner">Detailed fiqh rulings vary across schools — confirm verified local guidance before printing.</div>
      <div class="card">
        <h3>Preparation &amp; Aadab Checklist</h3>
        ${data.itikafChecklist.map((item) => `<div class="check-row"><span class="check-box"></span> ${esc(item)}</div>`).join('')}
      </div>
      <div class="card"><h3>Personal Daily Schedule Inside Itikaf</h3>${lines(8)}</div>
      ${ramadanFooter('Itikaf Guide', meta.authorCredit)}
    </section>

    <section id="sunnah-roze" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Sunnah Roze Guide &amp; Tracker</h2><span class="page-tag">Year-Round Fasting</span></div>
      ${data.sunnahRoze
        .map(
          (r) => `
        <div class="card">
          <h3>${esc(r.name)}${unverifiedBadge(r.verified)}</h3>
          <p>${esc(r.note)}</p>
          <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;">
            ${Array.from({ length: r.slots }, (_, idx) => `<span class="mini-box">☐ Day ${idx + 1}: ______</span>`).join('')}
          </div>
        </div>`,
        )
        .join('')}
      ${ramadanFooter('Sunnah Roze', meta.authorCredit)}
    </section>

    <section id="salah-guide" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Salah Guide &amp; Khushu Checklist</h2><span class="page-tag">Calm Focus</span></div>
      <div class="card">
        <h3>Before &amp; During Prayer Check</h3>
        <div class="check-row"><span class="check-box"></span> Unhurried wudu with quiet breath</div>
        <div class="check-row"><span class="check-box"></span> Phone silenced and out of sight</div>
        <div class="check-row"><span class="check-box"></span> Stand calmly and recall you are speaking to Allah</div>
        <div class="check-row"><span class="check-box"></span> Pause briefly in rukoo, rising, sujood, and sitting</div>
        <div class="check-row"><span class="check-box"></span> Sit a minute after salam for quiet remembrance</div>
      </div>
      <div class="card"><h3>My Rakat Notes &amp; Areas to Learn</h3><p style="font-size:8pt;color:#6B6254;">[School-specific step details intentionally left editable — pending review by @Propheticechoes]</p>${lines(8)}</div>
      ${ramadanFooter('Salah Guide', meta.authorCredit)}
    </section>

    <section id="reference-index" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Daily Ayat / 99 Names / Seerah / Prophets</h2><span class="page-tag">Editable Reference Index</span></div>
      <div class="review-banner">All religious text slots on this index are intentionally unverified placeholders awaiting human review by @Propheticechoes.</div>
      <div class="card"><h3>Daily Ayat &amp; Hadith Notes</h3><p>${esc(data.religiousPlaceholders.dailyAyatHadithNote.text)}</p>${lines(3)}</div>
      <div class="card"><h3>99 Names of Allah Reflection Index</h3><p>${esc(data.religiousPlaceholders.namesOfAllahNote.text)}</p>${lines(3)}</div>
      <div class="card"><h3>Seerah Timeline Index</h3><p>${esc(data.religiousPlaceholders.seerahTimelineNote.text)}</p>${lines(3)}</div>
      <div class="card"><h3>Prophets' Stories Reflection Index</h3><p>${esc(data.religiousPlaceholders.prophetsStoriesNote.text)}</p>${lines(3)}</div>
      ${ramadanFooter('Reference Index', meta.authorCredit)}
    </section>

    <section id="credits" class="page">
      ${ramadanNavBar()}
      <div class="page-head"><h2>Credits &amp; Sadaqah Jariyah Notice</h2><span class="page-tag">Qirtas Free Edition</span></div>
      <div class="card" style="padding:18px;">
        <h3 style="font-size:15pt;">${esc(meta.authorCredit)}</h3>
        <p style="font-size:11pt;color:#142B22;margin-top:10px;line-height:1.6;"><strong>${esc(meta.notice)}</strong></p>
        <p style="margin-top:12px;">Edition: ${esc(meta.edition)}</p>
        <p>This planner is completely free — no payment, no subscription, and no resale permitted. Please share it freely with family, friends, and students for personal benefit.</p>
      </div>
      <div class="card">
        <h3>Content Verification Checklist (Before Public Release)</h3>
        <p>${esc(data.reviewNote)}</p>
      </div>
      ${ramadanFooter('Credits', meta.authorCredit)}
    </section>
  </body>
  </html>`;
}

function tahajjudNavBar() {
  return `
    <div class="nav-bar">
      <a class="nav-tab primary" href="#th-hub">Hub</a>
      <a class="nav-tab" href="#th-sunnat">Sunnat Tareeqa</a>
      <a class="nav-tab" href="#th-duas">Makhsoos Du'as</a>
      <a class="nav-tab" href="#th-tracker">30-Night Tracker</a>
      <a class="nav-tab" href="#th-journal-1">Reflections</a>
      <a class="nav-tab" href="#th-credits">Credits</a>
    </div>
  `;
}

function buildTahajjudHtml(data) {
  const { meta } = data;
  const journalPages = [];
  for (let i = 0; i < data.reflectionPrompts.length; i += 2) {
    const pair = data.reflectionPrompts.slice(i, i + 2);
    const pageNo = i / 2 + 1;
    journalPages.push(`
      <section id="th-journal-${pageNo}" class="page">
        ${tahajjudNavBar()}
        <div class="page-head">
          <h2>Night Reflection &amp; Answered-Du'a Journal (${pageNo})</h2>
          <span class="page-tag">
            <a href="${pageNo > 1 ? `#th-journal-${pageNo - 1}` : '#th-tracker'}">← Prev</a>
            &nbsp;|&nbsp;
            <a href="${pageNo < 4 ? `#th-journal-${pageNo + 1}` : '#th-credits'}">Next →</a>
          </span>
        </div>
        ${pair
          .map(
            (p) => `
          <div class="card" style="padding:14px;">
            <h3>Night ${p.night} — Quiet Check-In</h3>
            <p>${esc(p.prompt)}</p>
            ${lines(8)}
            <p style="margin-top:8px;font-weight:600;color:#142B22;">Answered-Du'a / Gratitude Note:</p>
            ${lines(3)}
          </div>`,
          )
          .join('')}
        <div class="page-footer"><span>${esc(meta.authorCredit)} • Tahajjud Planner</span><span><a href="#th-hub">Back to Hub ↑</a></span></div>
      </section>`);
  }

  return `<!doctype html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${esc(meta.title)}</title>
    <style>${baseStyles('#F59E0B', 'linear-gradient(155deg, #11131A 0%, #1C1A26 52%, #2B1F16 100%)')}</style>
  </head>
  <body>
    <section id="th-cover" class="page cover">
      <div class="cover-ring"></div>
      <div class="cover-ring-2"></div>
      <div>
        <span class="cover-badge">Separate Dedicated Companion</span>
        <h1>${esc(meta.title)}</h1>
        <p class="cover-sub">${esc(meta.subtitle)}<br/>${esc(meta.edition)}</p>
        <a class="cover-btn" href="#th-hub">Open Tahajjud Hub →</a>
      </div>
      <div class="cover-footer">
        <strong>${esc(meta.authorCredit)}</strong><br/>
        ${esc(meta.notice)}
      </div>
    </section>

    <section id="th-hub" class="page">
      ${tahajjudNavBar()}
      <div class="page-head"><h2>Tahajjud Navigation Hub</h2><span class="page-tag">Tap any section</span></div>
      <div class="review-banner">${esc(data.reviewNote)}</div>
      <div class="hub-grid" style="grid-template-columns:1fr 1fr;">
        <a class="hub-tile" href="#th-sunnat"><strong>1. Poora Sunnat Tareeqa</strong><span>Timeline, wudu, rakat slots &amp; khushu</span></a>
        <a class="hub-tile" href="#th-duas"><strong>2. Makhsoos Tahajjud Du'as</strong><span>Editable verified du'a placeholders</span></a>
        <a class="hub-tile" href="#th-tracker"><strong>3. 30-Night Tahajjud Tracker</strong><span>Consistent night-by-night grid</span></a>
        <a class="hub-tile" href="#th-journal-1"><strong>4. Night Reflections &amp; Answered Du'as</strong><span>8 reflection spreads (pages 1–4)</span></a>
        <a class="hub-tile" href="#th-journal-2"><strong>Journal Spread 2 (Nights 3–4)</strong><span>Answered-du'a &amp; calm reflection</span></a>
        <a class="hub-tile" href="#th-journal-3"><strong>Journal Spread 3 (Nights 5–6)</strong><span>Habits &amp; forgiveness lines</span></a>
        <a class="hub-tile" href="#th-journal-4"><strong>Journal Spread 4 (Nights 7–8)</strong><span>Weekly review &amp; gratitude</span></a>
        <a class="hub-tile" href="#th-credits"><strong>5. Credits &amp; Sadaqah Jariyah</strong><span>Free edition terms &amp; attribution</span></a>
      </div>
      <div class="card" style="margin-top:14px;">
        <h3>Quick Start Tonight</h3>
        <div class="check-row"><span class="check-box"></span> Set a calm alarm 25–30 minutes before Fajr</div>
        <div class="check-row"><span class="check-box"></span> Make sincere niyyah before sleeping</div>
        <div class="check-row"><span class="check-box"></span> Start small and steady rather than exhausting yourself</div>
        <div class="check-row"><span class="check-box"></span> Log the night gently in the <a href="#th-tracker" style="text-decoration:underline;">30-Night Tracker</a></div>
      </div>
      <div class="page-footer"><span>${esc(meta.authorCredit)} • Tahajjud Planner</span><span><a href="#th-hub">Hub</a></span></div>
    </section>

    <section id="th-sunnat" class="page">
      ${tahajjudNavBar()}
      <div class="page-head"><h2>Poora Sunnat Tareeqa</h2><span class="page-tag">Checklist &amp; Timeline</span></div>
      ${data.sunnatTareeqaSteps
        .map(
          (step, idx) => `
        <div class="card">
          <h3>${idx + 1}. ${esc(step.title)} <span class="page-tag" style="margin-left:6px;">${esc(step.phase)}</span>${unverifiedBadge(step.verified)}</h3>
          <p>${esc(step.detail)}</p>
        </div>`,
        )
        .join('')}
      <div class="page-footer"><span>${esc(meta.authorCredit)} • Tahajjud Planner</span><span><a href="#th-duas">Next: Du'as →</a></span></div>
    </section>

    <section id="th-duas" class="page">
      ${tahajjudNavBar()}
      <div class="page-head"><h2>Rasool Allah ﷺ ki Makhsoos Tahajjud Du'as</h2><span class="page-tag">Pending Review Slots</span></div>
      <div class="review-banner">All authentic Arabic wordings and source references are intentionally left as pending-review placeholders until verified by @Propheticechoes.</div>
      ${data.makhsoosDuas
        .map(
          (d) => `
        <div class="card">
          <h3>${esc(d.title)}${unverifiedBadge(d.verified)}</h3>
          <div class="arabic-slot">${esc(d.arabic)}</div>
          ${d.transliteration ? `<p style="font-size:8pt;"><strong>Transliteration:</strong> ${esc(d.transliteration)}</p>` : ''}
          <p style="font-size:8.4pt;">${esc(d.translation)}</p>
          <p style="font-size:7.6pt;color:#6B6254;"><em>${esc(d.reference)}</em></p>
        </div>`,
        )
        .join('')}
      <div class="page-footer"><span>${esc(meta.authorCredit)} • Tahajjud Planner</span><span><a href="#th-tracker">Next: 30-Night Tracker →</a></span></div>
    </section>

    <section id="th-tracker" class="page">
      ${tahajjudNavBar()}
      <div class="page-head"><h2>30-Night Tahajjud Tracker</h2><span class="page-tag">Steady Night Habit</span></div>
      <table class="tbl">
        <thead><tr><th>Night</th><th>Date</th><th>Woke Up</th><th>Rakats</th><th>Du'a</th><th>Witr</th><th>Mood / Note</th></tr></thead>
        <tbody>
          ${Array.from({ length: 30 }, (_, i) => `<tr><td><strong>Night ${i + 1}</strong></td><td></td><td>☐</td><td></td><td>☐</td><td>☐</td><td></td></tr>`).join('')}
        </tbody>
      </table>
      <div class="page-footer"><span>${esc(meta.authorCredit)} • Tahajjud Planner</span><span><a href="#th-journal-1">Next: Reflections →</a></span></div>
    </section>

    ${journalPages.join('\n')}

    <section id="th-credits" class="page">
      ${tahajjudNavBar()}
      <div class="page-head"><h2>Credits &amp; Sadaqah Jariyah Notice</h2><span class="page-tag">Qirtas Free Companion</span></div>
      <div class="card" style="padding:18px;">
        <h3 style="font-size:15pt;">${esc(meta.authorCredit)}</h3>
        <p style="font-size:11pt;color:#142B22;margin-top:10px;line-height:1.6;"><strong>${esc(meta.notice)}</strong></p>
        <p style="margin-top:12px;">Edition: ${esc(meta.edition)}</p>
        <p>Keep this planner free for personal reflection and share it without resale.</p>
      </div>
      <div class="card"><h3>Review Reminder</h3><p>${esc(data.reviewNote)}</p></div>
      <div class="page-footer"><span>${esc(meta.authorCredit)} • Tahajjud Planner</span><span><a href="#th-hub">Back to Hub ↑</a></span></div>
    </section>
  </body>
  </html>`;
}

function inspectPdfBuffer(buf) {
  const header = buf.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new Error(`Invalid PDF header: ${header}`);
  }
  if (buf.byteLength <= MIN_PDF_BYTES || buf.byteLength > MAX_PDF_BYTES) {
    throw new Error(
      `PDF byte size out of bounds (${buf.byteLength}); expected (${MIN_PDF_BYTES}, ${MAX_PDF_BYTES}].`,
    );
  }
  const text = buf.toString('latin1');
  const pageMatches = text.match(/\/Type\s*\/Page\b(?!s)/g) ?? [];
  const linkMatches = text.match(/\/Subtype\s*\/Link\b/g) ?? [];
  const destMatches = text.match(/\/Dest\b|\/GoTo\b/g) ?? [];
  return {
    bytes: buf.byteLength,
    pageCount: pageMatches.length,
    linkCount: linkMatches.length,
    destOrGotoCount: destMatches.length,
    sha256Hex: createHash('sha256').update(buf).digest('hex'),
  };
}

async function renderOne(browser, spec) {
  const page = await browser.newPage({
    viewport: { width: 794, height: 1123 },
    deviceScaleFactor: 1.01,
  });

  try {
    await page.setContent(spec.html, { waitUntil: 'load' });
    await page.emulateMedia({ media: 'print' });

    const pdfPath = join(OUTPUT_DIR, spec.meta.outputFilename);
    const pdfBytes = await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      tagged: false,
    });

    const stats = inspectPdfBuffer(pdfBytes);
    if (stats.linkCount < MIN_INTERNAL_LINKS) {
      throw new Error(
        `${spec.meta.outputFilename}: expected >= ${MIN_INTERNAL_LINKS} internal PDF /Link annotations, got ${stats.linkCount}`,
      );
    }

    // Render crisp ~800px-wide thumbnail of Page 1 cover
    await page.emulateMedia({ media: 'screen' });
    const coverEl = page.locator('section.cover').first();
    const coverPath = join(OUTPUT_DIR, spec.meta.coverFilename);
    await coverEl.screenshot({ path: coverPath });

    return {
      slug: spec.meta.id,
      title: spec.meta.title,
      category: spec.category,
      description: spec.description,
      filename: spec.meta.outputFilename,
      coverFilename: spec.meta.coverFilename,
      authorCredit: '@Propheticechoes',
      ...stats,
    };
  } finally {
    await page.close();
  }
}

async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const ramadanRaw = JSON.parse(
    readFileSync(join(CONTENT_DIR, 'ramadan-planner.json'), 'utf8'),
  );
  const tahajjudRaw = JSON.parse(
    readFileSync(join(CONTENT_DIR, 'tahajjud-planner.json'), 'utf8'),
  );

  const ramadan = ramadanSchema.parse(ramadanRaw);
  const tahajjud = tahajjudSchema.parse(tahajjudRaw);

  const browser = await chromium.launch();
  try {
    const manifest = [];
    manifest.push(
      await renderOne(browser, {
        meta: ramadan.meta,
        category: 'ramadan_planner',
        description:
          "Free clickable Ramadan & Daily Planner covering 30 daily spreads, prayer & 30-Juz trackers, Laylat al-Qadr, du'as, Suhoor/Iftar, Sadaqah, Rescue Page, Behnon ke liye alternatives, Study/Work balance, Eid, Hifz, 30 Sunnah, Shukr, Tawbah, Itikaf, Sunnah Roze, Salah guide, and editable reference index.",
        html: buildRamadanHtml(ramadan),
      }),
    );
    manifest.push(
      await renderOne(browser, {
        meta: tahajjud.meta,
        category: 'tahajjud_planner',
        description:
          "Separate dedicated free clickable Tahajjud Planner with Sunnat tareeqa checklist/timeline, editable makhsoos Tahajjud du'a slots, 30-night tracker, and night reflection & answered-du'a journal.",
        html: buildTahajjudHtml(tahajjud),
      }),
    );

    const manifestPath = join(OUTPUT_DIR, 'manifest.json');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    for (const item of manifest) {
      console.log(
        `GENERATED ${item.filename} | ${item.bytes} bytes | ${item.pageCount} pages | ${item.linkCount} /Link | ${item.destOrGotoCount} /Dest+/GoTo | sha256=${item.sha256Hex.slice(0, 12)}...`,
      );
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
