import 'server-only';
import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import {
  closeSync,
  createReadStream,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { isValidIsoDate } from '@/lib/dates';
import { requireEnv, serverEnv } from '@/lib/env';
import { assertLocalDriverAllowed } from '@/lib/local-mode';
import { getLocalStorageRoot, getR2Config } from '@/lib/r2';
import { createAdminClient } from '@/lib/supabase/admin';

export const DEFAULT_SUPABASE_STORAGE_BUCKET = 'qirtas-posts';

export const POST_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
  'text/csv',
] as const;

export const POST_STORAGE_KEY_RE =
  /^posts\/[0-9]{4}\/[0-9]{2}\/[0-9]{2}\/[a-z0-9._-]+\.(pdf|png|jpg|jpeg|webp|txt|md|csv)$/;

const SIGNATURE_DOMAIN = 'qirtas-post-file-v1';

export type AllowedPostExt =
  'pdf' | 'png' | 'jpg' | 'jpeg' | 'webp' | 'txt' | 'md' | 'csv';

export type SavePostFileInput = {
  postDate: string;
  fileBytes: Uint8Array;
  ext: AllowedPostExt;
  contentType: string;
};

export type SavePostFileResult = {
  storageDriver: 'local' | 'r2' | 'supabase';
  storageKey: string;
};

export type AdminUploadTargetResult = {
  storageDriver: 'supabase';
  storageKey: string;
  signedUrl: string;
  token: string;
  bucket: string;
};

export type PostUrlDisposition = 'inline' | 'attachment';

export function getSupabaseStorageBucket(): string {
  return (
    serverEnv.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_SUPABASE_STORAGE_BUCKET
  );
}

export function isValidPostStorageKey(storageKey: string): boolean {
  if (!storageKey || storageKey.includes('..') || storageKey.includes('\\')) {
    return false;
  }
  return POST_STORAGE_KEY_RE.test(storageKey);
}

export function resolveSafeLocalPostPath(storageKey: string): string | null {
  if (!isValidPostStorageKey(storageKey)) return null;
  const root = getLocalStorageRoot();
  const fullPath = resolve(root, storageKey);
  if (!fullPath.startsWith(`${root}${sep}`)) return null;
  return fullPath;
}

function getR2Client(): { client: S3Client; bucket: string } {
  const cfg = getR2Config();
  return {
    bucket: cfg.bucket,
    client: new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    }),
  };
}

function signPayload(
  key: string,
  disp: PostUrlDisposition,
  exp: string,
  filename: string,
): string {
  const secret = requireEnv('LEAD_SESSION_SECRET');
  return createHmac('sha256', secret)
    .update(`${SIGNATURE_DOMAIN}\n${key}\n${disp}\n${exp}\n${filename}`)
    .digest('base64url');
}

export async function createAdminUploadTarget(input: {
  postDate: string;
  ext: AllowedPostExt;
}): Promise<AdminUploadTargetResult> {
  if (!isValidIsoDate(input.postDate)) {
    throw new Error(`Invalid postDate for storage path: ${input.postDate}`);
  }
  if (serverEnv.STORAGE_DRIVER !== 'supabase') {
    throw new Error(
      `Direct signed upload targets require STORAGE_DRIVER=supabase (got "${serverEnv.STORAGE_DRIVER ?? ''}").`,
    );
  }
  const [y, m, d] = input.postDate.split('-');
  const storageKey = `posts/${y}/${m}/${d}/${randomUUID()}.${input.ext}`;
  const bucket = getSupabaseStorageBucket();
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUploadUrl(storageKey, { upsert: false });

  if (error || !data) {
    throw new Error(
      `Failed to create signed upload URL: ${error?.message ?? 'missing response'}`,
    );
  }

  return {
    storageDriver: 'supabase',
    storageKey: data.path,
    signedUrl: data.signedUrl,
    token: data.token,
    bucket,
  };
}

const HEAD_CAPTURE_BYTES = 65_536; // 64 KiB
const PDF_PAGE_RE = /\/Type\s*\/Page\b(?!s)/g;

export type StreamInspectResult =
  | {
      ok: true;
      sizeBytes: number;
      sha256Hex: string;
      headBytes: Uint8Array;
      fullBytes: Uint8Array | null;
      pdfPageCount: number | null;
    }
  | { ok: false; reason: 'missing' | 'too_large' | 'read_error' };

export async function inspectPostObjectStream(
  storageKey: string,
  options: {
    maxBytes: number;
    collectFullBytes?: boolean;
    countPdfPages?: boolean;
  },
): Promise<StreamInspectResult> {
  if (!isValidPostStorageKey(storageKey))
    return { ok: false, reason: 'missing' };

  const driver = serverEnv.STORAGE_DRIVER;
  const maxBytes = options.maxBytes;
  const collectFullBytes = Boolean(options.collectFullBytes);
  const shouldCountPages = Boolean(options.countPdfPages);

  const hash = createHash('sha256');
  let totalBytes = 0;
  let headFilled = 0;
  const headBuf = Buffer.allocUnsafe(HEAD_CAPTURE_BYTES);
  const fullChunks: Buffer[] = [];
  let pageCount = 0;
  let pageOverlap = '';

  const processChunk = (chunk: Buffer): boolean => {
    totalBytes += chunk.byteLength;
    if (totalBytes > maxBytes) {
      return false;
    }
    hash.update(chunk);

    if (headFilled < HEAD_CAPTURE_BYTES) {
      const remaining = HEAD_CAPTURE_BYTES - headFilled;
      const toCopy = Math.min(remaining, chunk.byteLength);
      chunk.copy(headBuf, headFilled, 0, toCopy);
      headFilled += toCopy;
    }

    if (collectFullBytes) {
      fullChunks.push(chunk);
    }

    if (shouldCountPages) {
      const combined = pageOverlap + chunk.toString('latin1');
      const matches = combined.match(PDF_PAGE_RE);
      if (matches) pageCount += matches.length;
      pageOverlap = combined.slice(Math.max(0, combined.length - 64));
    }

    return true;
  };

  if (driver === 'supabase') {
    const bucket = getSupabaseStorageBucket();
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUrl(storageKey, 120);
    if (error || !data?.signedUrl) {
      return { ok: false, reason: 'missing' };
    }

    let response: Response;
    try {
      response = await fetch(data.signedUrl, { cache: 'no-store' });
    } catch {
      return { ok: false, reason: 'read_error' };
    }
    if (response.status === 404) return { ok: false, reason: 'missing' };
    if (!response.ok || !response.body) {
      return { ok: false, reason: 'read_error' };
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > maxBytes) {
        await response.body.cancel().catch(() => {});
        return { ok: false, reason: 'too_large' };
      }
    }

    const reader = response.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        if (!processChunk(Buffer.from(value))) {
          await reader.cancel().catch(() => {});
          return { ok: false, reason: 'too_large' };
        }
      }
    } catch {
      await reader.cancel().catch(() => {});
      return { ok: false, reason: 'read_error' };
    }
  } else if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const fullPath = resolveSafeLocalPostPath(storageKey);
    if (!fullPath || !existsSync(fullPath)) {
      return { ok: false, reason: 'missing' };
    }
    const size = statSync(fullPath).size;
    if (size > maxBytes) return { ok: false, reason: 'too_large' };

    const stream = createReadStream(fullPath);
    try {
      for await (const raw of stream) {
        const chunk = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
        if (!processChunk(chunk)) {
          stream.destroy();
          return { ok: false, reason: 'too_large' };
        }
      }
    } catch {
      return { ok: false, reason: 'read_error' };
    }
  } else {
    return { ok: false, reason: 'read_error' };
  }

  return {
    ok: true,
    sizeBytes: totalBytes,
    sha256Hex: hash.digest('hex'),
    headBytes: new Uint8Array(headBuf.subarray(0, headFilled)),
    fullBytes: collectFullBytes
      ? new Uint8Array(Buffer.concat(fullChunks))
      : null,
    pdfPageCount: shouldCountPages && pageCount > 0 ? pageCount : null,
  };
}

export async function savePostFile({
  postDate,
  fileBytes,
  ext,
  contentType,
}: SavePostFileInput): Promise<SavePostFileResult> {
  if (!isValidIsoDate(postDate)) {
    throw new Error(`Invalid postDate for storage path: ${postDate}`);
  }
  const [y, m, d] = postDate.split('-');
  const storageKey = `posts/${y}/${m}/${d}/${randomUUID()}.${ext}`;

  const driver = serverEnv.STORAGE_DRIVER;
  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const fullPath = resolveSafeLocalPostPath(storageKey);
    if (!fullPath) {
      throw new Error('Refusing unsafe local post storage path.');
    }
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, Buffer.from(fileBytes));
    return { storageDriver: 'local', storageKey };
  }

  if (driver === 'supabase') {
    const bucket = getSupabaseStorageBucket();
    const admin = createAdminClient();
    const { error } = await admin.storage
      .from(bucket)
      .upload(storageKey, Buffer.from(fileBytes), {
        contentType,
        upsert: false,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    return { storageDriver: 'supabase', storageKey };
  }

  if (driver === 'r2') {
    const { client, bucket } = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: fileBytes,
        ContentType: contentType,
      }),
    );
    return { storageDriver: 'r2', storageKey };
  }

  throw new Error(
    `Storage misconfigured: STORAGE_DRIVER must be "local", "supabase", or "r2" (got "${driver ?? ''}").`,
  );
}

export async function deletePostFile(storageKey: string): Promise<void> {
  if (!isValidPostStorageKey(storageKey)) return;

  const driver = serverEnv.STORAGE_DRIVER;
  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const fullPath = resolveSafeLocalPostPath(storageKey);
    if (fullPath && existsSync(fullPath)) {
      rmSync(fullPath, { force: true });
    }
    return;
  }

  if (driver === 'supabase') {
    const bucket = getSupabaseStorageBucket();
    const admin = createAdminClient();
    await admin.storage.from(bucket).remove([storageKey]);
    return;
  }

  if (driver === 'r2') {
    const { client, bucket } = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      }),
    );
  }
}

export function getPostContentType(storageKey: string): string {
  const lower = storageKey.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
  if (lower.endsWith('.md')) return 'text/markdown; charset=utf-8';
  if (lower.endsWith('.csv')) return 'text/csv; charset=utf-8';
  return 'image/jpeg';
}

export async function createPostSignedUrl(
  storageKey: string,
  filename: string,
  options: { inline: boolean; ttlSeconds?: number },
): Promise<string> {
  if (!isValidPostStorageKey(storageKey)) {
    throw new Error('Invalid post storage key.');
  }

  const safeFilename = filename.replace(/["\r\n/\\]/g, '_') || 'qirtas-file';
  const ttlSeconds = Math.min(Math.max(options.ttlSeconds ?? 300, 60), 900);
  const disp: PostUrlDisposition = options.inline ? 'inline' : 'attachment';

  const driver = serverEnv.STORAGE_DRIVER;
  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const exp = String(Math.floor(Date.now() / 1000) + ttlSeconds);
    const sig = signPayload(storageKey, disp, exp, safeFilename);
    const params = new URLSearchParams({
      key: storageKey,
      disp,
      exp,
      fn: safeFilename,
      sig,
    });
    return `/api/posts/file?${params.toString()}`;
  }

  if (driver === 'supabase') {
    const bucket = getSupabaseStorageBucket();
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUrl(
        storageKey,
        ttlSeconds,
        options.inline ? undefined : { download: safeFilename },
      );
    if (error || !data?.signedUrl) {
      throw new Error(
        `Supabase signed URL failed: ${error?.message ?? 'missing URL'}`,
      );
    }
    return data.signedUrl;
  }

  if (driver === 'r2') {
    const { client, bucket } = getR2Client();
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      ResponseContentDisposition: `${disp}; filename="${safeFilename}"`,
      ResponseContentType: getPostContentType(storageKey),
    });
    return getSignedUrl(client, command, { expiresIn: ttlSeconds });
  }

  throw new Error(
    `Storage misconfigured: STORAGE_DRIVER must be "local", "supabase", or "r2" (got "${driver ?? ''}").`,
  );
}

export function verifyPostFileSignature(
  key: string,
  disp: string,
  exp: string,
  filename: string,
  sig: string,
):
  | {
      ok: true;
      filePath: string;
      disp: PostUrlDisposition;
      filename: string;
      contentType: string;
    }
  | { ok: false; status: 400 | 403 } {
  if (!isValidPostStorageKey(key)) return { ok: false, status: 400 };
  if (disp !== 'inline' && disp !== 'attachment') {
    return { ok: false, status: 400 };
  }
  if (!/^\d{9,12}$/.test(exp) || !sig) return { ok: false, status: 400 };

  const expSeconds = Number(exp);
  if (!Number.isSafeInteger(expSeconds) || expSeconds < Date.now() / 1000) {
    return { ok: false, status: 403 };
  }

  const safeFilename = filename.replace(/["\r\n/\\]/g, '_') || 'qirtas-file';
  const expected = signPayload(key, disp, exp, safeFilename);
  const actualBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (
    actualBuf.byteLength !== expectedBuf.byteLength ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return { ok: false, status: 403 };
  }

  const filePath = resolveSafeLocalPostPath(key);
  if (!filePath) return { ok: false, status: 400 };

  return {
    ok: true,
    filePath,
    disp,
    filename: safeFilename,
    contentType: getPostContentType(key),
  };
}

export function statLocalPostFile(filePath: string): number | null {
  try {
    const root = getLocalStorageRoot();
    if (!resolve(filePath).startsWith(`${root}${sep}`)) return null;
    const stats = statSync(filePath);
    if (!stats.isFile()) return null;
    return stats.size;
  } catch {
    return null;
  }
}

export function readLocalPostByteRange(
  filePath: string,
  start: number,
  end: number,
): Buffer | null {
  let fd: number | null = null;
  try {
    const root = getLocalStorageRoot();
    if (!resolve(filePath).startsWith(`${root}${sep}`)) return null;
    const length = end - start + 1;
    if (length <= 0) return null;
    const buffer = Buffer.allocUnsafe(length);
    fd = openSync(filePath, 'r');
    const bytesRead = readSync(fd, buffer, 0, length, start);
    return buffer.subarray(0, bytesRead);
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
