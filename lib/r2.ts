import 'server-only';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireEnv, serverEnv } from '@/lib/env';
import { publicEnv } from '@/lib/env.public';
import { assertLocalDriverAllowed } from '@/lib/local-mode';
import {
  PRESIGNED_URL_TTL_SECONDS,
  getPlannerAsset,
  type PlannerAsset,
} from '@/lib/planner-files';
import { safeEqual } from '@/lib/tokens';

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

function sanitizeFilename(filename: string): string {
  return filename.replace(/["\r\n/\\]/g, '_');
}

function signLocalPayload(assetKey: string, expUnixSeconds: number): string {
  const secret = requireEnv('LEAD_SESSION_SECRET');
  return createHmac('sha256', secret)
    .update(`${assetKey}:${expUnixSeconds}`, 'utf8')
    .digest('base64url');
}

export function getLocalStorageRoot(): string {
  const configured = serverEnv.LOCAL_STORAGE_DIR?.trim() || '.local-storage';
  return resolve(process.cwd(), configured);
}

export function resolveSafeLocalAssetPath(assetKey: string): {
  asset: PlannerAsset;
  filePath: string;
} {
  if (
    !assetKey ||
    assetKey.includes('..') ||
    assetKey.includes('\\') ||
    isAbsolute(assetKey)
  ) {
    throw new Error('Invalid local storage asset key.');
  }

  const asset = getPlannerAsset(assetKey);
  if (!asset) {
    throw new Error(`Disallowed planner asset key: ${assetKey}`);
  }

  const root = getLocalStorageRoot();
  const filePath = resolve(root, asset.key);
  const rel = relative(root, filePath);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('Local storage path traversal blocked.');
  }

  return { asset, filePath };
}

export function getR2Config(): R2Config {
  return {
    accountId: requireEnv('R2_ACCOUNT_ID'),
    accessKeyId: requireEnv('R2_ACCESS_KEY_ID'),
    secretAccessKey: requireEnv('R2_SECRET_ACCESS_KEY'),
    bucket: requireEnv('R2_BUCKET_NAME'),
  };
}

export function assertR2Configured(): void {
  getR2Config();
}

export function assertStorageConfigured(assetKey?: string): void {
  const driver = serverEnv.STORAGE_DRIVER;

  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    requireEnv('LEAD_SESSION_SECRET');
    if (assetKey !== undefined) {
      const { filePath } = resolveSafeLocalAssetPath(assetKey);
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        throw new Error(`Local planner file missing: ${assetKey}`);
      }
    }
    return;
  }

  if (driver === 'r2') {
    getR2Config();
    if (assetKey !== undefined && !getPlannerAsset(assetKey)) {
      throw new Error(`Disallowed planner asset key: ${assetKey}`);
    }
    return;
  }

  throw new Error(
    `Storage misconfigured: STORAGE_DRIVER must be "local" or "r2" (got "${driver ?? ''}").`,
  );
}

export function verifyLocalDownloadSignature(
  assetKey: string,
  expRaw: string,
  sig: string,
):
  | { ok: true; asset: PlannerAsset; filePath: string }
  | { ok: false; status: 400 | 403 } {
  assertLocalDriverAllowed('storage:local');

  let resolved: { asset: PlannerAsset; filePath: string };
  try {
    resolved = resolveSafeLocalAssetPath(assetKey);
  } catch {
    return { ok: false, status: 400 };
  }

  if (!/^\d+$/.test(expRaw) || !sig) {
    return { ok: false, status: 403 };
  }

  const exp = Number(expRaw);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(exp) || exp <= nowSec) {
    return { ok: false, status: 403 };
  }

  const expected = signLocalPayload(resolved.asset.key, exp);
  if (!safeEqual(sig, expected)) {
    return { ok: false, status: 403 };
  }

  return { ok: true, ...resolved };
}

export function readLocalAssetFile(filePath: string): Buffer | null {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return null;
  }
  return readFileSync(filePath);
}

function createR2Client(): { client: S3Client; bucket: string } {
  const { accountId, accessKeyId, secretAccessKey, bucket } = getR2Config();

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return { client, bucket };
}

export async function createPresignedDownloadUrl(
  assetKey: string,
  filename: string,
  expiresInSeconds = PRESIGNED_URL_TTL_SECONDS,
): Promise<string> {
  const driver = serverEnv.STORAGE_DRIVER;

  if (driver === 'local') {
    assertLocalDriverAllowed('storage:local');
    const { asset, filePath } = resolveSafeLocalAssetPath(assetKey);
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      throw new Error(`Local planner file missing: ${asset.key}`);
    }
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = signLocalPayload(asset.key, exp);
    const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
    const params = new URLSearchParams({
      key: asset.key,
      exp: String(exp),
      sig,
    });
    return `${base}/api/download/file?${params.toString()}`;
  }

  if (driver === 'r2') {
    const allowedAsset = getPlannerAsset(assetKey);
    if (!allowedAsset) {
      throw new Error(`Disallowed planner asset key: ${assetKey}`);
    }

    const { client, bucket } = createR2Client();
    const safeName = sanitizeFilename(filename || allowedAsset.filename);

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: allowedAsset.key,
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    });

    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  throw new Error(
    `Storage misconfigured: STORAGE_DRIVER must be "local" or "r2" (got "${driver ?? ''}").`,
  );
}
