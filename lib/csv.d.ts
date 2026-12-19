export type ParsedCsv = {
  headers: string[];
  records: Array<Record<string, string>>;
};

export function parseCsv(input: string): ParsedCsv;
export function csvEscape(value: unknown): string;
export function serializeCsv(
  headers: readonly string[],
  records: Array<Record<string, unknown>>,
): string;
