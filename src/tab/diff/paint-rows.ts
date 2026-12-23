import type { ChangedLine, Piece } from "../../domain/piece";
import { formatLineCount } from "../labels";

/** Code that stands out in a file. */
export interface Highlight {
  pieces: readonly Piece[];
  lines: ReadonlySet<ChangedLine>;
}

export interface PaintOptions {
  /** Code of the current step; null when the file is shown on its own. */
  step: Highlight | null;
  isRead(line: ChangedLine): boolean;
  isWrapped: boolean;
}

interface RowLine {
  number: number;
  /** Null for an unchanged line. */
  changed: ChangedLine | null;
}

/** Colors @pierre/diffs gives to punctuation and comments. */
const PUNCTUATION_COLOR = /#636363|#8a8a8a/i;
const COMMENT_COLOR = /#737373/i;

/** Above this share of changed characters a line is shown without marks inside it. */
const REWRITTEN_SHARE = 0.45;

/** Finishes the markup of @pierre/diffs: the step's code, read marks, punctuation and hanging indents. */
export function paintRows(root: ShadowRoot, options: PaintOptions): void {
  for (const code of root.querySelectorAll("[data-code]")) paintCode(code, options);
  for (const separator of root.querySelectorAll("[data-unmodified-lines]")) translateSeparator(separator);
}

function paintCode(code: Element, { step, isRead, isWrapped }: PaintOptions): void {
  setFlag(code, "data-focused", step !== null);
  const gutter = code.querySelector("[data-gutter]")?.children ?? [];
  const rows = code.querySelector("[data-content]")?.children ?? [];
  for (const [index, row] of [...rows].entries()) {
    const line = readRowLine(row);
    if (line === null || !(row instanceof HTMLElement)) continue;
    for (const element of [row, gutter[index]]) {
      if (element === undefined) continue;
      setFlag(element, "data-focus", step !== null && isHighlighted(line, step));
      setFlag(element, "data-change", line.changed !== null);
      setFlag(element, "data-read", line.changed !== null && isRead(line.changed));
    }
    setFlag(row, "data-whole", isRewritten(row));
    setHangingIndent(row, isWrapped);
    paintTokens(row);
  }
}

function readRowLine(row: Element): RowLine | null {
  const number = Number(row.getAttribute("data-line") ?? 0);
  if (number === 0) return null;
  const type = row.getAttribute("data-line-type") ?? "";
  if (type.startsWith("change-addition")) return { number, changed: `+${number}` };
  if (type.startsWith("change-deletion")) return { number, changed: `-${number}` };
  return { number, changed: null };
}

function isHighlighted({ number, changed }: RowLine, { pieces, lines }: Highlight): boolean {
  if (changed !== null && lines.has(changed)) return true;
  if (changed?.startsWith("-")) return pieces.some((piece) => piece.lines === null);
  return pieces.some(
    ({ lines: range }) => range === null || (range.side === "new" && number >= range.from && number <= range.to),
  );
}

function isRewritten(row: Element): boolean {
  const length = (element: Element) => (element.textContent ?? "").trim().length;
  const changed = [...row.querySelectorAll("[data-diff-span]")].reduce((sum, span) => sum + length(span), 0);
  return changed > length(row) * REWRITTEN_SHARE;
}

function setHangingIndent(row: HTMLElement, isWrapped: boolean): void {
  const [spaces = ""] = /^[ \t]*/.exec(row.textContent ?? "") ?? [];
  const indent = spaces.replaceAll("\t", "    ").length + 2;
  const textIndent = isWrapped ? `-${indent}ch` : "";
  if (row.style.textIndent === textIndent) return;
  row.style.textIndent = textIndent;
  row.style.paddingLeft = isWrapped ? `calc(${indent + 1}ch + 4px)` : "";
}

function paintTokens(row: Element): void {
  const isComment = /^(\/\/|\/?\*|#)/.test((row.textContent ?? "").trim());
  for (const token of row.querySelectorAll("span:not(:has(*))")) {
    const style = token.getAttribute("style") ?? "";
    setFlag(token, "data-punct", !isComment && PUNCTUATION_COLOR.test(style));
    setFlag(token, "data-note", COMMENT_COLOR.test(style));
  }
}

function translateSeparator(separator: Element): void {
  const [, count] = /^(\d+) unmodified/.exec(separator.textContent ?? "") ?? [];
  if (count !== undefined) separator.textContent = `${formatLineCount(Number(count))} без изменений`;
}

/** Writes only a real change: the rows are painted again after every render. */
function setFlag(element: Element, name: string, isOn: boolean): void {
  if (element.hasAttribute(name) !== isOn) element.toggleAttribute(name, isOn);
}
