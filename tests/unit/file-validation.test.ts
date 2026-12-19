import { describe, expect, it } from 'vitest';
import {
  MAX_POST_CSV_BYTES,
  MAX_POST_IMAGE_BYTES,
  MAX_POST_TEXT_BYTES,
  countPdfPages,
  detectImageType,
  isPdfMagicBytes,
  sanitizeOriginalFilename,
  slugifyTitle,
  validatePostFile,
} from '@/lib/file-validation';

describe('lib/file-validation', () => {
  it('accepts valid PDF, PNG, JPEG, WebP, TXT, MD, and CSV files', () => {
    const pdfBytes = new TextEncoder().encode(
      '%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Pages >> endobj',
    );
    expect(isPdfMagicBytes(pdfBytes)).toBe(true);
    expect(countPdfPages(pdfBytes)).toBe(1);
    const pdfRes = validatePostFile('planner.pdf', pdfBytes);
    expect(pdfRes.ok).toBe(true);
    if (pdfRes.ok) {
      expect(pdfRes.contentFormat).toBe('pdf');
      expect(pdfRes.pageCount).toBe(1);
    }

    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]);
    expect(detectImageType(png)).toEqual({
      ext: 'png',
      contentType: 'image/png',
    });
    expect(validatePostFile('card.png', png)).toMatchObject({
      ok: true,
      contentFormat: 'image',
      ext: 'png',
    });

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(validatePostFile('photo.jpg', jpg)).toMatchObject({
      ok: true,
      contentFormat: 'image',
      ext: 'jpg',
    });

    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    ]);
    expect(validatePostFile('graphic.webp', webp)).toMatchObject({
      ok: true,
      contentFormat: 'image',
      ext: 'webp',
    });

    const txt = new TextEncoder().encode(
      'Assalamu Alaikum\n<script>literal</script>',
    );
    expect(validatePostFile('notes.txt', txt)).toMatchObject({
      ok: true,
      contentFormat: 'text',
      ext: 'txt',
    });

    const md = new TextEncoder().encode('# Heading\n- item 1');
    expect(validatePostFile('guide.md', md)).toMatchObject({
      ok: true,
      contentFormat: 'text',
      ext: 'md',
    });

    const csv = new TextEncoder().encode('day,task\n1,"Suhoor, water"\n');
    expect(validatePostFile('schedule.csv', csv)).toMatchObject({
      ok: true,
      contentFormat: 'csv',
      ext: 'csv',
    });
  });

  it('rejects dangerous, archive, and office extensions with actionable messages', () => {
    const sample = new TextEncoder().encode('hello');
    for (const bad of [
      'evil.html',
      'page.htm',
      'icon.svg',
      'app.js',
      'run.exe',
      'pack.zip',
    ]) {
      const res = validatePostFile(bad, sample);
      expect(res.ok, bad).toBe(false);
      if (!res.ok) expect(res.error).toBe('disallowed_extension');
    }

    for (const office of ['notes.docx', 'sheet.xlsx', 'deck.pptx']) {
      const res = validatePostFile(office, sample);
      expect(res.ok, office).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe('unsupported_office_format');
        expect(res.message).toContain('PDF');
      }
    }
  });

  it('rejects spoofed magic bytes, binary disguised as txt/csv, HTML docs, and oversized files', () => {
    const fakeText = new TextEncoder().encode('not a pdf');
    expect(validatePostFile('fake.pdf', fakeText)).toMatchObject({
      ok: false,
      error: 'invalid_pdf_magic',
    });
    expect(validatePostFile('fake.png', fakeText)).toMatchObject({
      ok: false,
      error: 'invalid_image_magic',
    });

    const binaryBytes = new Uint8Array([0x41, 0x00, 0x42]);
    expect(validatePostFile('bin.txt', binaryBytes)).toMatchObject({
      ok: false,
      error: 'invalid_utf8_text',
    });
    expect(validatePostFile('bin.csv', binaryBytes)).toMatchObject({
      ok: false,
      error: 'invalid_utf8_text',
    });

    const htmlDoc = new TextEncoder().encode(
      '<!DOCTYPE html><html><body>x</body></html>',
    );
    expect(validatePostFile('disguised.txt', htmlDoc)).toMatchObject({
      ok: false,
      error: 'html_document_disallowed',
    });

    const badCsv = new TextEncoder().encode('a,b\nonly-one-col\n');
    expect(validatePostFile('broken.csv', badCsv)).toMatchObject({
      ok: false,
      error: 'invalid_csv',
    });

    expect(
      validatePostFile('big.txt', new Uint8Array(MAX_POST_TEXT_BYTES + 1)),
    ).toMatchObject({ ok: false, status: 413 });
    expect(
      validatePostFile('big.csv', new Uint8Array(MAX_POST_CSV_BYTES + 1)),
    ).toMatchObject({ ok: false, status: 413 });
    expect(
      validatePostFile('big.png', new Uint8Array(MAX_POST_IMAGE_BYTES + 1)),
    ).toMatchObject({ ok: false, status: 413 });
  });

  it('slugifies titles and sanitizes filenames safely', () => {
    expect(slugifyTitle('Ramadan Planner 2026–2027!')).toBe(
      'ramadan-planner-2026-2027',
    );
    expect(sanitizeOriginalFilename('../../bad\\name?.pdf')).toBe('name_.pdf');
  });
});
