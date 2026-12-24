import type { SelectedLineRange } from "@pierre/diffs";
import { readRowLine } from "./paint-rows";

/** A character of a diff. It stays valid when the viewer writes its rows again or drops them. */
interface CodePoint {
  /** The place of the row among all rows of the diff. */
  row: number;
  /** Characters of the row before the point. */
  offset: number;
  line: number;
  side: "additions" | "deletions";
}

/** The ends of the text selected in a diff, in the order of the code. */
export interface CodeSpan {
  start: CodePoint;
  end: CodePoint;
  isBackward: boolean;
}

/** What the reader means by the selected text. */
export interface SelectedCode {
  lines: SelectedLineRange;
  /** The selected part of a line; null when whole lines or several lines are selected. */
  fragment: string | null;
}

/** Rows the viewer keeps in the page: the visible ones and some around them. */
export function listRows(root: ShadowRoot): Element[] {
  return [...root.querySelectorAll("[data-content] > [data-line]")];
}

export function readRowIndex(row: Element): number {
  return Number.parseInt(row.getAttribute("data-line-index") ?? "", 10);
}

/**
 * Reads the browser's selection inside a diff; the part of it outside the diff is left out.
 * An end of `known` whose row is not in the page any more keeps its place.
 */
export function readSpan(root: ShadowRoot, known: CodeSpan | null = null): CodeSpan | null {
  const range = findRange(root);
  if (range === null) return null;
  const all = listRows(root);
  const rows = all.filter((row) => range.intersectsNode(row));
  const [first, last] = [rows[0], rows.at(-1)];
  const start = first && toPoint(first, measureUpTo(first, range.startContainer, range.startOffset) ?? 0);
  const end = last && toPoint(last, measureUpTo(last, range.endContainer, range.endOffset) ?? readText(last).length);
  if (!start || !end) return null;
  const isStartDropped = known !== null && first === all[0] && known.start.row < start.row;
  const isEndDropped = known !== null && last === all.at(-1) && known.end.row > end.row;
  return {
    start: isStartDropped ? known.start : start,
    end: isEndDropped ? known.end : end,
    isBackward: document.getSelection()?.direction === "backward",
  };
}

/** Selects the part of a span that is in the page; false when none of it is. */
export function selectSpan(root: ShadowRoot, { start, end, isBackward }: CodeSpan): boolean {
  const rows = listRows(root).filter((row) => readRowIndex(row) >= start.row && readRowIndex(row) <= end.row);
  const [first, last] = [rows[0], rows.at(-1)];
  if (first === undefined || last === undefined) return false;
  const from = findText(first, readRowIndex(first) === start.row ? start.offset : 0);
  const to = findText(last, readRowIndex(last) === end.row ? end.offset : readText(last).length);
  const [base, extent] = isBackward ? [to, from] : [from, to];
  document.getSelection()?.setBaseAndExtent(base.node, base.offset, extent.node, extent.offset);
  return true;
}

/** Null when nothing but spaces is selected. Ends without selected text are left out. */
export function readSelectedCode(root: ShadowRoot, { start, end }: CodeSpan): SelectedCode | null {
  const rows = listRows(root)
    .filter((row) => readRowIndex(row) >= start.row && readRowIndex(row) <= end.row)
    .map((row) => {
      const index = readRowIndex(row);
      const text = readText(row);
      const part = text.slice(index === start.row ? start.offset : 0, index === end.row ? end.offset : undefined);
      return { row, whole: text.trim(), part: part.trim() };
    })
    .filter(({ part }) => part !== "");
  const [first, last] = [rows[0], rows.at(-1)];
  if (first === undefined || last === undefined) return null;
  const isInPage = (point: CodePoint) => listRows(root).some((row) => readRowIndex(row) === point.row);
  const from = isInPage(start) ? toPoint(first.row, 0) : start;
  const to = isInPage(end) ? toPoint(last.row, 0) : end;
  if (from === null || to === null) return null;
  return {
    lines: { start: from.line, side: from.side, end: to.line, endSide: to.side },
    fragment: from.row === to.row && first.part !== first.whole ? first.part : null,
  };
}

function findRange(root: ShadowRoot): Range | null {
  const [selected] = document.getSelection()?.getComposedRanges({ shadowRoots: [root] }) ?? [];
  if (selected === undefined || selected.collapsed) return null;
  const { startContainer, startOffset, endContainer, endOffset } = selected;
  const holdsStart = root.contains(startContainer);
  const holdsEnd = root.contains(endContainer);
  if (!holdsStart && !holdsEnd) return null;
  const range = document.createRange();
  range.selectNodeContents(root);
  if (holdsStart) range.setStart(startContainer, startOffset);
  if (holdsEnd) range.setEnd(endContainer, endOffset);
  return range;
}

function toPoint(row: Element, offset: number): CodePoint | null {
  const line = readRowLine(row);
  if (line === null) return null;
  return {
    row: readRowIndex(row),
    offset,
    line: line.number,
    side: line.changed?.startsWith("-") ? "deletions" : "additions",
  };
}

function readText(row: Element): string {
  return row.textContent ?? "";
}

/** Characters of a row before a position in the page; null when the position is outside the row. */
function measureUpTo(row: Element, node: Node, offset: number): number | null {
  if (!row.contains(node)) return null;
  const before = document.createRange();
  before.selectNodeContents(row);
  before.setEnd(node, offset);
  return before.toString().length;
}

function findText(row: Element, offset: number): { node: Node; offset: number } {
  const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  let left = offset;
  for (let node = texts.nextNode(); node !== null; node = texts.nextNode()) {
    const { length } = node as Text;
    if (left <= length) return { node, offset: left };
    left -= length;
  }
  return { node: row, offset: row.childNodes.length };
}
