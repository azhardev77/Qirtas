import { describe, expect, it } from 'vitest';
import {
  convertRowsToTarget,
  parseCsv,
  parseVerifiedFlag,
  serializeCsv,
} from '../../scripts/import-content-csv.mjs';

describe('scripts/import-content-csv.mjs', () => {
  it('parses RFC-4180 CSV with UTF-8 Arabic, BOM, CRLF, quoted commas, quotes, and multiline text', () => {
    const csv =
      '\uFEFFid,category,title,arabic,transliteration,meaning,source,tags,verified\r\n' +
      'dua-1,morning_evening,"Morning, Calm ""Remembrance""","بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ","Bismillah","Line 1\r\nLine 2, with comma","Verified Ref #1","morning|fajr",true\r\n';

    const { headers, records } = parseCsv(csv);
    expect(headers).toHaveLength(9);
    expect(records).toHaveLength(1);
    expect(records[0]).toEqual({
      id: 'dua-1',
      category: 'morning_evening',
      title: 'Morning, Calm "Remembrance"',
      arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      transliteration: 'Bismillah',
      meaning: 'Line 1\r\nLine 2, with comma',
      source: 'Verified Ref #1',
      tags: 'morning|fajr',
      verified: 'true',
    });

    const result = convertRowsToTarget('duas', headers, records);
    expect(result).toEqual([
      {
        id: 'dua-1',
        category: 'morning_evening',
        title: 'Morning, Calm "Remembrance"',
        arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
        transliteration: 'Bismillah',
        meaning: 'Line 1\r\nLine 2, with comma',
        source: 'Verified Ref #1',
        tags: ['morning', 'fajr'],
        verified: true,
      },
    ]);

    // Round-trip serialize escapes quotes/commas/newlines cleanly
    const out = serializeCsv(headers, records);
    expect(parseCsv(out).records).toEqual(records);
  });

  it('rejects missing required columns', () => {
    const csv = 'id,category,title\ndua-1,general,Only partial columns\n';
    const { headers, records } = parseCsv(csv);
    expect(() => convertRowsToTarget('duas', headers, records)).toThrow(
      /Missing required CSV column/,
    );
  });

  it('validates verified flags strictly', () => {
    expect(parseVerifiedFlag('true', 'row 2')).toBe(true);
    expect(parseVerifiedFlag('YES', 'row 2')).toBe(true);
    expect(parseVerifiedFlag('1', 'row 2')).toBe(true);
    expect(parseVerifiedFlag('false', 'row 2')).toBe(false);
    expect(parseVerifiedFlag('0', 'row 2')).toBe(false);
    expect(parseVerifiedFlag('', 'row 2')).toBe(false);
    expect(() => parseVerifiedFlag('maybe', 'row 2')).toThrow(
      /Invalid verified value/,
    );
  });

  it('rejects invalid dua category and malformed column counts', () => {
    const badCat =
      'id,category,title,arabic,transliteration,meaning,source,tags,verified\n' +
      'x,invalid_cat,Title,Arabic,,Meaning,Source,,false\n';
    const parsed = parseCsv(badCat);
    expect(() =>
      convertRowsToTarget('duas', parsed.headers, parsed.records),
    ).toThrow();

    expect(() => parseCsv('a,b,c\n1,2\n')).toThrow(/expected 3/);
    expect(() => parseCsv('a,b\n"unterminated,2\n')).toThrow(/Unterminated/);
  });
});
