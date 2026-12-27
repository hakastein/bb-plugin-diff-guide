import { useEffect, useMemo, useReducer, useRef, type CSSProperties } from "react";
import type { HunkTokens, RenderToken, TokenNode } from "react-diff-view";
import type { Side } from "../../domain/piece";
import { getSide, readRow } from "../diff/diff-rows";
import type { FileDiff } from "../diff/file-diff";
import type { LineColors, LineTokens } from "../highlight/line-colors";
import type { DiffStyle } from "../state/use-diff-style";
import { splitLine, type LinePart } from "./line-parts";
import type { ScreenLine } from "./screen-lines";
import { markWords } from "./word-marks";

interface LineToken extends TokenNode {
  type: "line";
  row: number;
  side: Side;
  indent: number;
  isUnterminated: boolean;
  parts: LinePart[];
}

interface Cell {
  colors: LineTokens | undefined;
  partner: number | undefined;
  tokens: LineToken[];
}

interface LineTokensInput {
  diff: FileDiff;
  colors: LineColors;
  partners: ReadonlyMap<number, number>;
  layout: DiffStyle;
  lines: readonly ScreenLine[];
}

const SIDES = ["old", "new"] as const;

/** What the cells of the drawn lines show. A cell keeps its array while its look is the same, so only changed cells are drawn again. */
export function useLineTokens({ diff, colors, partners, layout, lines }: LineTokensInput): HunkTokens {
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

  const findTokens = (index: number, side: Side): LineToken[] => {
    const row = diff.rows[index]!;
    const found = colors.find(side, row[side]);
    const partner = partners.get(index);
    const known = cells.get(`${side} ${index}`);
    if (known && known.colors === found && known.partner === partner) return known.tokens;
    const text = readRow(diff.text, row, side);
    const other = partner === undefined ? null : readRow(diff.text, diff.rows[partner]!);
    const marks =
      other === null ? [] : markWords(side === "old" ? { old: text, new: other } : { old: other, new: text })[side];
    const token: LineToken = {
      type: "line",
      row: index,
      side,
      indent: measureIndent(text),
      isUnterminated: diff.unterminated.has(side) && row[side] === diff.text[side].length,
      parts: splitLine(text, found, marks),
    };
    cells.set(`${side} ${index}`, { colors: found, partner, tokens: [token] });
    return cells.get(`${side} ${index}`)!.tokens;
  };

  const tokens = { old: [], new: [] } as Record<Side, TokenNode[][]>;
  for (const line of lines) {
    for (const side of SIDES) {
      const index = line[side];
      if (index === null || (layout === "unified" && getSide(diff.rows[index]!) !== side)) continue;
      tokens[side][diff.rows[index]![side] - 1] = findTokens(index, side);
    }
  }
  return tokens;
}

export const renderLine: RenderToken = (token) => {
  const { row, side, indent, isUnterminated, parts } = token as LineToken;
  return (
    <div
      key="line"
      className="diff-code-line"
      data-row={row}
      data-side={side}
      data-unterminated={isUnterminated || undefined}
      style={{ "--indent": `${indent}ch` } as CSSProperties}
    >
      {parts.map(({ text, isMarked, color, fontStyle = 0 }, index) => (
        <span
          key={index}
          className={isMarked ? "diff-code-mark" : undefined}
          style={{
            color,
            fontStyle: fontStyle & 1 ? "italic" : undefined,
            fontWeight: fontStyle & 2 ? "bold" : undefined,
            textDecoration: fontStyle & 4 ? "underline" : undefined,
          }}
        >
          {text}
        </span>
      ))}
    </div>
  );
};

function measureIndent(text: string): number {
  const [spaces = ""] = /^[ \t]*/.exec(text) ?? [];
  return spaces.replaceAll("\t", "    ").length;
}
