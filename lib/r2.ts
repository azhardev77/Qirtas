import 'server-only';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireEnv } from '@/lib/env';
import {
  PRESIGNED_URL_TTL_SECONDS,
  getPlannerAsset,
} from '@/lib/planner-files';

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

function sanitizeFilename(filename: string): string {
  return filename.replace(/["\r\n/\\]/g, '_');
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
