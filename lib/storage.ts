import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  closeSync,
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
import { publicEnv } from '@/lib/env.public';
import { assertLocalDriverAllowed } from '@/lib/local-mode';
import { getLocalStorageRoot, getR2Config } from '@/lib/r2';

export const POST_STORAGE_KEY_RE =
  /^posts\/[0-9]{4}\/[0-9]{2}\/[0-9]{2}\/[a-z0-9._-]+\.(pdf|png|jpg|jpeg|webp)$/;

const SIGNATURE_DOMAIN = 'qirtas-post-file-v1';

export type SavePostFileInput = {
  postDate: string;
  fileBytes: Uint8Array;
  ext: 'pdf' | 'png' | 'jpg' | 'webp';
  contentType: string;
};

export type SavePostFileResult = {
  storageDriver: 'local' | 'r2';
  storageKey: string;
};

export type PostUrlDisposition = 'inline' | 'attachment';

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
    `Storage misconfigured: STORAGE_DRIVER must be "local" or "r2" (got "${driver ?? ''}").`,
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
  if (storageKey.endsWith('.pdf')) return 'application/pdf';
  if (storageKey.endsWith('.png')) return 'image/png';
  if (storageKey.endsWith('.webp')) return 'image/webp';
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

  const safeFilename = filename.replace(/["\r\n/\\]/g, '_') || 'qirtas.pdf';
  const ttlSeconds = Math.min(Math.max(options.ttlSeconds ?? 300, 60), 900);
  const disp: PostUrlDisposition = options.inline ? 'inline' : 'attachment';

  const driver = serverEnv.STORAGE_DRIVER;
  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const exp = String(Math.floor(Date.now() / 1000) + ttlSeconds);
    const sig = signPayload(storageKey, disp, exp, safeFilename);
    const url = new URL('/api/posts/file', publicEnv.NEXT_PUBLIC_SITE_URL);
    url.searchParams.set('key', storageKey);
    url.searchParams.set('disp', disp);
    url.searchParams.set('exp', exp);
    url.searchParams.set('fn', safeFilename);
    url.searchParams.set('sig', sig);
    return url.toString();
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
    `Storage misconfigured: STORAGE_DRIVER must be "local" or "r2" (got "${driver ?? ''}").`,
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

  const safeFilename = filename.replace(/["\r\n/\\]/g, '_') || 'qirtas.pdf';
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
