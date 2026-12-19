/**
 * RFC-4180 compliant CSV parser supporting UTF-8 (incl. Arabic), BOM stripping,
 * quoted fields with embedded commas, escaped quotes (""), and CRLF/LF newlines.
 * Shared across Node CLI scripts and browser UI (zero dependencies).
 * @param {string} input
 * @returns {{ headers: string[], records: Array<Record<string, string>> }}
 */
export function parseCsv(input) {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      if (field.length > 0) {
        throw new Error(`Unexpected quote mid-field at row ${rows.length + 1}`);
      }
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Unterminated quoted field in CSV input.');
  }
  row.push(field);
  if (row.some((cell) => cell.length > 0)) rows.push(row);

  if (rows.length === 0) {
    throw new Error('CSV input is empty.');
  }

  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((cols, idx) => {
    if (cols.length !== headers.length) {
      throw new Error(
        `Row ${idx + 2} has ${cols.length} columns, expected ${headers.length}.`,
      );
    }
    /** @type {Record<string, string>} */
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = cols[c];
    }
    return obj;
  });

  return { headers, records };
}

export function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeCsv(headers, records) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const rec of records) {
    lines.push(headers.map((h) => csvEscape(rec[h] ?? '')).join(','));
  }
  return `${lines.join('\n')}\n`;
}
