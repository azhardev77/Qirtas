export const MAX_POST_PDF_BYTES = 36_700_160; // 35 MiB
export const MAX_COVER_IMAGE_BYTES = 3_145_728; // 3 MiB

export const POST_CATEGORIES = [
  'ramadan_planner',
  'tahajjud_planner',
  'daily_pdf',
  'guide',
  'other',
] as const;

export type PostCategory = (typeof POST_CATEGORIES)[number];

export const POST_CATEGORY_LABELS: Record<PostCategory, string> = {
  ramadan_planner: 'Ramadan Planner',
  tahajjud_planner: 'Tahajjud Planner',
  daily_pdf: 'Daily PDF',
  guide: 'Guide',
  other: 'Other',
};

export const POST_STATUSES = ['draft', 'published', 'archived'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const COMMENT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'hidden',
] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const AUTHOR_CREDIT_DISPLAY = 'Written by @Propheticechoes';
export const SADAQAH_JARIYAH_NOTICE =
  'Free hai, sadaqah jariyah ki niyyat se. Share karein, lekin apne naam se na bechein.';

export type DetectedImageType = {
  ext: 'png' | 'jpg' | 'webp';
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
};

export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.byteLength >= 8) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return { ext: 'png', contentType: 'image/png' };
    }
  }

  if (bytes.byteLength >= 3) {
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { ext: 'jpg', contentType: 'image/jpeg' };
    }
  }

  if (bytes.byteLength >= 12) {
    // WebP: RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return { ext: 'webp', contentType: 'image/webp' };
    }
  }

  return null;
}

export function countPdfPages(bytes: Uint8Array): number | null {
  const text = Buffer.from(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  ).toString('latin1');
  const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
  if (!matches || matches.length === 0) return null;
  return matches.length;
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return base || 'qirtas-post';
}

export function sanitizeOriginalFilename(raw: string): string {
  const trimmed = raw.trim().replace(/^.*[\\/]/, '');
  const safe = trimmed.replace(/["\r\n/\\<>:|?*]/g, '_').slice(0, 200);
  return safe || 'qirtas-planner.pdf';
}
