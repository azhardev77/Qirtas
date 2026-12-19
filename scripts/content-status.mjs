#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CONTENT_DIR = resolve(process.cwd(), 'data/content');
const requireVerified = process.argv.includes('--require-verified');

function countVerifiedFlags(node, counts) {
  if (Array.isArray(node)) {
    for (const item of node) {
      countVerifiedFlags(item, counts);
    }
    return;
  }
  if (node && typeof node === 'object') {
    if (Object.prototype.hasOwnProperty.call(node, 'verified')) {
      if (typeof node.verified !== 'boolean') {
        throw new Error(
          `Invalid non-boolean "verified" value found: ${String(node.verified)}`,
        );
      }
      counts.total += 1;
      if (node.verified) counts.verified += 1;
      else counts.pending += 1;
    }
    for (const value of Object.values(node)) {
      countVerifiedFlags(value, counts);
    }
  }
}

function pct(verified, total) {
  if (total === 0) return '100.0%';
  return `${((verified / total) * 100).toFixed(1)}%`;
}

function main() {
  const files = readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const rows = [];
  let grandTotal = 0;
  let grandVerified = 0;
  let grandPending = 0;

  for (const file of files) {
    const raw = JSON.parse(readFileSync(resolve(CONTENT_DIR, file), 'utf8'));
    const counts = { total: 0, verified: 0, pending: 0 };
    countVerifiedFlags(raw, counts);
    rows.push({
      file,
      ...counts,
      percent: pct(counts.verified, counts.total),
    });
    grandTotal += counts.total;
    grandVerified += counts.verified;
    grandPending += counts.pending;
  }

  const colW = Math.max(10, ...rows.map((r) => r.file.length), 'TOTAL'.length);
  const pad = (s, w) => String(s).padEnd(w, ' ');
  const rpad = (s, w) => String(s).padStart(w, ' ');

  const header = `${pad('File', colW)} | ${rpad('Total', 5)} | ${rpad('Verified', 8)} | ${rpad('Pending', 7)} | ${rpad('% Verified', 10)}`;
  const divider = '-'.repeat(header.length);
  console.log(header);
  console.log(divider);
  for (const r of rows) {
    console.log(
      `${pad(r.file, colW)} | ${rpad(r.total, 5)} | ${rpad(r.verified, 8)} | ${rpad(r.pending, 7)} | ${rpad(r.percent, 10)}`,
    );
  }
  console.log(divider);
  console.log(
    `${pad('TOTAL', colW)} | ${rpad(grandTotal, 5)} | ${rpad(grandVerified, 8)} | ${rpad(grandPending, 7)} | ${rpad(pct(grandVerified, grandTotal), 10)}`,
  );

  if (requireVerified && grandPending > 0) {
    console.error(
      `\nERROR: ${grandPending} content entr${grandPending === 1 ? 'y' : 'ies'} still marked verified: false. Complete scholarly review before launch.`,
    );
    process.exit(1);
  }
}

main();
