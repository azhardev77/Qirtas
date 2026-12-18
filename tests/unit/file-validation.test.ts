import { describe, expect, it } from 'vitest';
import {
  countPdfPages,
  detectImageType,
  isPdfMagicBytes,
  sanitizeOriginalFilename,
  slugifyTitle,
} from '@/lib/file-validation';

describe('lib/file-validation', () => {
  it('validates %PDF- magic bytes and rejects spoofed files', () => {
    expect(isPdfMagicBytes(new TextEncoder().encode('%PDF-1.7\n...'))).toBe(
      true,
    );
    expect(isPdfMagicBytes(new TextEncoder().encode('<html>fake</html>'))).toBe(
      false,
    );
    expect(isPdfMagicBytes(new Uint8Array([0x25, 0x50, 0x44]))).toBe(false);
  });

  it('detects PNG, JPEG, and WebP magic bytes strictly', () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const fake = new TextEncoder().encode('not-an-image-at-all');

    expect(detectImageType(png)).toEqual({
      ext: 'png',
      contentType: 'image/png',
    });
    expect(detectImageType(jpg)).toEqual({
      ext: 'jpg',
      contentType: 'image/jpeg',
    });
    expect(detectImageType(webp)).toEqual({
      ext: 'webp',
      contentType: 'image/webp',
    });
    expect(detectImageType(fake)).toBeNull();
  });

  it('counts PDF pages excluding /Pages tree nodes', () => {
    const sample =
      '%PDF-1.4\n<< /Type /Pages /Count 2 >>\n<< /Type /Page >>\n<< /Type /Page >>';
    expect(countPdfPages(new TextEncoder().encode(sample))).toBe(2);
    expect(countPdfPages(new TextEncoder().encode('%PDF-1.4'))).toBeNull();
  });

  it('slugifies titles and sanitizes filenames safely', () => {
    expect(slugifyTitle('  Ramadan Planner (2026–2027)! ')).toBe(
      'ramadan-planner-2026-2027',
    );
    expect(sanitizeOriginalFilename('../../evil"name\r\n.pdf')).toBe(
      'evil_name__.pdf',
    );
  });
});
