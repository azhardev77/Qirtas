import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const DEFAULT_ASSET_KEY = 'planners/qirtas-ramadan-daily-planner.pdf';
const storageDir = resolve(
  process.cwd(),
  process.env.LOCAL_STORAGE_DIR?.trim() || '.local-storage',
);
const targetPath = resolve(storageDir, DEFAULT_ASSET_KEY);

// Minimal valid PDF-1.4 document with exact byte offsets in xref table
const objects = [
  '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
  '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
  '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
  '4 0 obj\n<< /Length 73 >>\nstream\nBT /F1 18 Tf 72 720 Td (Qirtas Local Free Planner Seed PDF) Tj ET\nendstream\nendobj\n',
  '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
];

let pdf = '%PDF-1.4\n';
const offsets = [0];
for (const obj of objects) {
  offsets.push(Buffer.byteLength(pdf, 'utf8'));
  pdf += obj;
}
const xrefStart = Buffer.byteLength(pdf, 'utf8');
pdf += `xref\n0 ${offsets.length}\n`;
pdf += '0000000000 65535 f \n';
for (let i = 1; i < offsets.length; i += 1) {
  pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
}
pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

mkdirSync(dirname(targetPath), { recursive: true });
writeFileSync(targetPath, Buffer.from(pdf, 'utf8'));
console.log(`Seeded local planner PDF at ${targetPath} (${pdf.length} bytes).`);
