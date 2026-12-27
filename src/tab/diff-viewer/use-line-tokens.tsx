import { useEffect, useMemo, useReducer, useRef } from "react";
import type { Side } from "../../domain/piece";
import { readRow, type Row } from "../diff/diff-rows";
import type { FileDiff } from "../diff/file-diff";
import type { LineColors, LineTokens } from "../highlight/line-colors";
import { splitLine, type LinePart } from "./line-parts";
import type { ScreenLine } from "./screen-lines";
import { markWords } from "./word-marks";

/** What the code cell of a row shows on one side. */
export interface LineToken {
  row: number;
  side: Side;
  isUnterminated: boolean;
  parts: LinePart[];
}

interface Cell {
  colors: LineTokens | undefined;
  partner: number | undefined;
  token: LineToken;
}

interface LineTokensInput {
  diff: FileDiff;
  colors: LineColors;
  partners: ReadonlyMap<number, number>;
  /** The drawn lines; the cells are repainted when their colors arrive. */
  lines: readonly ScreenLine[];
}

/** What the cells of the drawn lines show. A cell keeps its token while its look is the same, so only changed cells are drawn again. */
export function useLineTokens({
  diff,
  colors,
  partners,
  lines,
}: LineTokensInput): (index: number, side: Side) => LineToken {
  const [, repaint] = useReducer((count: number) => count + 1, 0);
  const cells = useMemo(() => new Map<string, Cell>(), [diff]);
  const drawn = useRef(lines);
  useEffect(() => {
    drawn.current = lines;
  });
  useEffect(
    () =>
      colors.subscribe((side, { from, to }) => {
        const isDrawn = drawn.current.some(({ [side]: index }) => {
          const line = index === null ? 0 : diff.rows[index]![side];
          return line >= from && line <= to;
        });
        if (isDrawn) repaint();
      }),
    [diff, colors],
  );

  return (index, side) => {
    const row = diff.rows[index]!;
    const found = colors.find(side, row[side]);
    const partner = partners.get(index);
    const key = `${side} ${index}`;
    const known = cells.get(key);
    if (known && known.colors === found && known.partner === partner) return known.token;
    const text = readRow(diff.text, row, side);
    const other = partner === undefined ? null : readRow(diff.text, diff.rows[partner]!);
    const marks =
      other === null ? [] : markWords(side === "old" ? { old: text, new: other } : { old: other, new: text })[side];
    const token = {
      row: index,
      side,
      isUnterminated: isUnterminated(diff, row, side),
      parts: splitLine(text, found, marks),
    };
    cells.set(key, { colors: found, partner, token });
    return token;
  };
}

/** Whether `row` is the last line of a side that has no line break at its end. */
export function isUnterminated(diff: FileDiff, row: Row, side: Side): boolean {
  return diff.unterminated.has(side) && row[side] === diff.text[side].length;
}
