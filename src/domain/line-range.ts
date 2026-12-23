/** Lines of a file, both ends included. */
export interface LineRange {
  from: number;
  to: number;
}

export function countLines(ranges: readonly LineRange[]): number {
  return ranges.reduce((sum, { from, to }) => sum + to - from + 1, 0);
}

export function listLines({ from, to }: LineRange): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export function intersect(a: LineRange, b: LineRange): LineRange | null {
  const from = Math.max(a.from, b.from);
  const to = Math.min(a.to, b.to);
  return from <= to ? { from, to } : null;
}

/** The parts of a range whose lines pass the test. */
export function selectLines(range: LineRange, isSelected: (line: number) => boolean): LineRange[] {
  const parts: LineRange[] = [];
  for (const line of listLines(range).filter(isSelected)) {
    const last = parts.at(-1);
    if (last?.to === line - 1) last.to = line;
    else parts.push({ from: line, to: line });
  }
  return parts;
}

export function formatRange({ from, to }: LineRange): string {
  return from === to ? `${from}` : `${from}-${to}`;
}
