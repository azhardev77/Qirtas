import { parseCsv } from '@/lib/csv.mjs';

export const MAX_POST_PDF_BYTES = 36_700_160; // 35 MiB
export const MAX_POST_IMAGE_BYTES = 10_485_760; // 10 MiB
export const MAX_POST_TEXT_BYTES = 2_097_152; // 2 MiB
export const MAX_POST_CSV_BYTES = 2_097_152; // 2 MiB
export const MAX_COVER_IMAGE_BYTES = 3_145_728; // 3 MiB

export const CONTENT_FORMATS = ['pdf', 'image', 'text', 'csv'] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const CONTENT_FORMAT_LABELS: Record<ContentFormat, string> = {
  pdf: 'PDF',
  image: 'Image',
  text: 'Text',
  csv: 'Table',
};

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

export const ALLOWED_UPLOAD_EXTENSIONS = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'txt',
  'md',
  'csv',
] as const;
export type AllowedUploadExt = (typeof ALLOWED_UPLOAD_EXTENSIONS)[number];

const OFFICE_EXTENSIONS = new Set([
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'odt',
  'ods',
  'odp',
]);

const DANGEROUS_EXTENSIONS = new Set([
  'html',
  'htm',
  'xhtml',
  'svg',
  'js',
  'mjs',
  'cjs',
  'ts',
  'exe',
  'bat',
  'cmd',
  'sh',
  'ps1',
  'dll',
  'zip',
  'tar',
  'gz',
  'rar',
  '7z',
]);

const OFFICE_CONVERT_HINT =
  'Word/Excel/PPT file ko Export → PDF (ya table ke liye CSV) karke upload karein taaki formatting har phone par sahi dikhe.';

const HTML_DOC_RE = /<!doctype\s+html|<html[\s>]|<svg[\s>]|<iframe[\s>]/i;

export type DetectedImageType = {
  ext: 'png' | 'jpg' | 'webp';
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
};

export function getFileExtension(filename: string): string {
  const base = filename.trim().replace(/^.*[\\/]/, '');
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function checkAllowedExtension(filename: string):
  | {
      ok: true;
      ext: AllowedUploadExt;
      contentFormat: ContentFormat;
      maxBytes: number;
      contentType: string;
    }
  | { ok: false; status: 400; error: string; message: string } {
  const ext = getFileExtension(filename);

  if (OFFICE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      status: 400,
      error: 'unsupported_office_format',
      message: OFFICE_CONVERT_HINT,
    };
  }

  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      status: 400,
      error: 'disallowed_extension',
      message: `".${ext}" files are not allowed for security reasons. Allowed formats: PDF, PNG, JPG, WebP, TXT, MD, CSV.`,
    };
  }

  switch (ext) {
    case 'pdf':
      return {
        ok: true,
        ext: 'pdf',
        contentFormat: 'pdf',
        maxBytes: MAX_POST_PDF_BYTES,
        contentType: 'application/pdf',
      };
    case 'png':
      return {
        ok: true,
        ext: 'png',
        contentFormat: 'image',
        maxBytes: MAX_POST_IMAGE_BYTES,
        contentType: 'image/png',
      };
    case 'jpg':
    case 'jpeg':
      return {
        ok: true,
        ext: ext === 'jpeg' ? 'jpeg' : 'jpg',
        contentFormat: 'image',
        maxBytes: MAX_POST_IMAGE_BYTES,
        contentType: 'image/jpeg',
      };
    case 'webp':
      return {
        ok: true,
        ext: 'webp',
        contentFormat: 'image',
        maxBytes: MAX_POST_IMAGE_BYTES,
        contentType: 'image/webp',
      };
    case 'txt':
      return {
        ok: true,
        ext: 'txt',
        contentFormat: 'text',
        maxBytes: MAX_POST_TEXT_BYTES,
        contentType: 'text/plain',
      };
    case 'md':
      return {
        ok: true,
        ext: 'md',
        contentFormat: 'text',
        maxBytes: MAX_POST_TEXT_BYTES,
        contentType: 'text/markdown',
      };
    case 'csv':
      return {
        ok: true,
        ext: 'csv',
        contentFormat: 'csv',
        maxBytes: MAX_POST_CSV_BYTES,
        contentType: 'text/csv',
      };
    default:
      return {
        ok: false,
        status: 400,
        error: 'unsupported_extension',
        message: `Unsupported file type. Allowed formats: PDF, PNG, JPG, WebP, TXT, MD, CSV. ${OFFICE_CONVERT_HINT}`,
      };
  }
}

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

function decodeStrictUtf8(bytes: Uint8Array): string | null {
  if (bytes.includes(0x00)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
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

export type ValidatedPostFile =
  | {
      ok: true;
      contentFormat: ContentFormat;
      ext: AllowedUploadExt;
      contentType: string;
      pageCount: number | null;
    }
  | { ok: false; status: 400 | 413; error: string; message: string };

export function validatePostFile(
  filename: string,
  bytes: Uint8Array,
): ValidatedPostFile {
  const extCheck = checkAllowedExtension(filename);
  if (!extCheck.ok) return extCheck;

  if (bytes.byteLength === 0) {
    return {
      ok: false,
      status: 400,
      error: 'empty_file',
      message: 'The selected file is empty.',
    };
  }

  if (bytes.byteLength > extCheck.maxBytes) {
    const mb = Math.round(extCheck.maxBytes / (1024 * 1024));
    return {
      ok: false,
      status: 413,
      error: 'file_too_large',
      message: `${CONTENT_FORMAT_LABELS[extCheck.contentFormat]} files must be ${mb} MB or smaller.`,
    };
  }

  if (extCheck.contentFormat === 'pdf') {
    if (!isPdfMagicBytes(bytes)) {
      return {
        ok: false,
        status: 400,
        error: 'invalid_pdf_magic',
        message: 'File content is not a valid PDF (%PDF- header missing).',
      };
    }
    return {
      ok: true,
      contentFormat: 'pdf',
      ext: 'pdf',
      contentType: 'application/pdf',
      pageCount: countPdfPages(bytes),
    };
  }

  if (extCheck.contentFormat === 'image') {
    const detected = detectImageType(bytes);
    if (!detected) {
      return {
        ok: false,
        status: 400,
        error: 'invalid_image_magic',
        message: 'File content is not a valid PNG, JPEG, or WebP image.',
      };
    }
    return {
      ok: true,
      contentFormat: 'image',
      ext: detected.ext,
      contentType: detected.contentType,
      pageCount: null,
    };
  }

  const decoded = decodeStrictUtf8(bytes);
  if (decoded === null) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_utf8_text',
      message:
        'Binary or non-UTF-8 content cannot be uploaded as a text or CSV file.',
    };
  }

  if (extCheck.contentFormat === 'text') {
    if (HTML_DOC_RE.test(decoded)) {
      return {
        ok: false,
        status: 400,
        error: 'html_document_disallowed',
        message:
          'HTML/SVG document markup is not allowed in text or Markdown posts.',
      };
    }
    return {
      ok: true,
      contentFormat: 'text',
      ext: extCheck.ext,
      contentType: extCheck.contentType,
      pageCount: null,
    };
  }

  try {
    const parsed = parseCsv(decoded);
    if (parsed.headers.length === 0) {
      throw new Error('CSV headers are empty.');
    }
  } catch (err) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_csv',
      message:
        err instanceof Error
          ? `Invalid CSV file: ${err.message}`
          : 'Invalid CSV file.',
    };
  }

  return {
    ok: true,
    contentFormat: 'csv',
    ext: 'csv',
    contentType: 'text/csv',
    pageCount: null,
  };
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
