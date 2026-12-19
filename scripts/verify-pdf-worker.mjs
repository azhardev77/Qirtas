import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REPO_ROOT = process.cwd();
const SRC_PATH = resolve(
  REPO_ROOT,
  'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
);
const DST_PATH = resolve(REPO_ROOT, 'public/pdf.worker.min.mjs');

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

if (!existsSync(SRC_PATH)) {
  console.error(`Missing source PDF worker: ${SRC_PATH}`);
  process.exit(1);
}
if (!existsSync(DST_PATH)) {
  console.error(`Missing public PDF worker: ${DST_PATH}`);
  process.exit(1);
}

const srcHash = sha256(SRC_PATH);
const dstHash = sha256(DST_PATH);

if (srcHash !== dstHash) {
  console.error(
    `PDF worker SHA-256 mismatch!\n  node_modules: ${srcHash}\n  public/:      ${dstHash}\nCopy node_modules/pdfjs-dist/build/pdf.worker.min.mjs to public/pdf.worker.min.mjs.`,
  );
  process.exit(1);
}

console.log(
  `PDF worker verified: SHA-256 matches (${srcHash.slice(0, 12)}...).`,
);
