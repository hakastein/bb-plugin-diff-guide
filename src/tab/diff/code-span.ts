import { intersect, listLines, type LineRange } from "../../domain/line-range";
import type { Side } from "../../domain/piece";
import type { DiffItem } from "./diff-items";
import { getSide, readRow } from "./diff-rows";
import type { FileDiff } from "./file-diff";

export type Column = "unified" | Side;

const COLUMN_SIGNS: Record<Column, string> = { unified: "+- ", new: "+ ", old: "- " };

interface CodePoint {
  row: number;
  /** Characters of the row before the point. */
  offset: number;
}

export interface CodeSpan {
  column: Column;
  start: CodePoint;
  end: CodePoint;
  isBackward: boolean;
}

export interface SelectedCode {
  column: Column;
  rows: LineRange;
  /** The selected part of a line; null when whole lines or several lines are selected. */
  fragment: string | null;
}

type Code = Pick<FileDiff, "rows" | "text">;

export function listShownRows(
  { rows }: Pick<Code, "rows">,
  items: readonly DiffItem[],
  column: Column,
  range: LineRange,
) {
  return items
    .map((item) => {
      const shown = "rows" in item ? intersect(item.rows, range) : null;
      return shown ? listLines(shown).filter((index) => COLUMN_SIGNS[column].includes(rows[index]!.sign)) : [];
    })
    .filter((run) => run.length > 0);
}

export function readSelectedCode(code: Code, items: readonly DiffItem[], span: CodeSpan): SelectedCode | null {
  const lines = listSpanLines(code, items, span).filter(({ part }) => part.trim() !== "");
  const [first, last] = [lines[0], lines.at(-1)];
  if (first === undefined || last === undefined) return null;
  const isFragment = first === last && first.part.trim() !== first.whole.trim();
  return {
    column: span.column,
    rows: { from: first.row, to: last.row },
    fragment: isFragment ? first.part.trim() : null,
  };
}

export function readSpanText(code: Code, items: readonly DiffItem[], span: CodeSpan): string {
  return listSpanLines(code, items, span)
    .map(({ part }) => part)
    .join("\n");
}

function listSpanLines(code: Code, items: readonly DiffItem[], { column, start, end }: CodeSpan) {
  return listShownRows(code, items, column, { from: start.row, to: end.row })
    .flat()
    .map((index) => {
      const row = code.rows[index]!;
      const whole = readRow(code.text, row, column === "old" ? "old" : getSide(row));
      const part = whole.slice(index === start.row ? start.offset : 0, index === end.row ? end.offset : undefined);
      return { row: index, whole, part };
    });
}
