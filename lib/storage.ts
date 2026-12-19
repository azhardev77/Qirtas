import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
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

export async function downloadPostObjectBytes(
  storageKey: string,
): Promise<Uint8Array | null> {
  if (!isValidPostStorageKey(storageKey)) return null;
  const driver = serverEnv.STORAGE_DRIVER;

  if (driver === 'supabase') {
    const bucket = getSupabaseStorageBucket();
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(bucket)
      .download(storageKey, {}, { cache: 'no-store' });
    if (error || !data) return null;
    const buf = await data.arrayBuffer();
    return new Uint8Array(buf);
  }

  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const fullPath = resolveSafeLocalPostPath(storageKey);
    if (!fullPath || !existsSync(fullPath)) return null;
    return new Uint8Array(readFileSync(fullPath));
  }

  return null;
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
