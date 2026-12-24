import type { LineRange } from "./line-range";

/** `count` lines from `start` became `newCount` lines from `newStart`; an insertion before `start` has no old lines. */
export interface LineEdit {
  start: number;
  count: number;
  newStart: number;
  newCount: number;
}

/** What was edited on each side of a file's diff, from top to bottom. */
export interface FileEdits {
  old: LineEdit[];
  new: LineEdit[];
}

/** The number of an unedited line after the edits; null for an edited one. */
export function moveLine(line: number, edits: readonly LineEdit[]): number | null {
  const last = edits.findLast(({ start }) => start <= line);
  if (last === undefined) return line;
  if (line < last.start + last.count) return null;
  return line - (last.start + last.count) + last.newStart + last.newCount;
}

/** Whether a line got its text in one of the edits. */
export function isEdited(line: number, edits: readonly LineEdit[]): boolean {
  return edits.some(({ newStart, newCount }) => line >= newStart && line < newStart + newCount);
}

/**
 * The same code after the edits. An edit that reaches into the range belongs to it with all of its new lines;
 * lines inserted right before or after the range do not. `range` is null when none of its lines are left.
 */
export function moveRange(
  { from, to }: LineRange,
  edits: readonly LineEdit[],
): { range: LineRange | null; isEdited: boolean } {
  const own = edits.filter(({ start, count }) =>
    count === 0 ? from < start && start <= to : start <= to && start + count > from,
  );
  const first = own.find(({ start, count }) => start <= from && start + count > from);
  const last = own.findLast(({ start, count }) => start <= to && start + count > to);
  const range = {
    from: first ? first.newStart : (moveLine(from, edits) ?? from),
    to: last ? last.newStart + last.newCount - 1 : (moveLine(to, edits) ?? to),
  };
  return { range: range.from <= range.to ? range : null, isEdited: own.length > 0 };
}
