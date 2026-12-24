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

/** Two columns show the old code in `deletions` and the new code in `additions`. */
export type Column = "unified" | "additions" | "deletions";

export interface CodeSpan {
  column: Column;
  start: CodePoint;
  end: CodePoint;
  isBackward: boolean;
}

/** What the reader means by the selected text. */
export interface SelectedCode {
  column: Column;
  lines: SelectedLineRange;
  /** The selected part of a line; null when whole lines or several lines are selected. */
  fragment: string | null;
}

/** Rows of a column the viewer keeps in the page: the visible ones and some around them. */
export function listRows(root: ShadowRoot, column: Column): Element[] {
  return [...root.querySelectorAll(`[data-${column}] > [data-content] > [data-line]`)];
}

export function listSpanRows(root: ShadowRoot, { column, start, end }: CodeSpan): Element[] {
  return listRows(root, column).filter((row) => readRowIndex(row) >= start.row && readRowIndex(row) <= end.row);
}

export function holdSelectionIn(root: ShadowRoot, pressed: EventTarget | undefined): Column | null {
  const column = pressed instanceof Node ? findColumn(pressed) : null;
  root.host.setAttribute("data-selected-column", column ?? "");
  return column;
}

/**
 * Moves the dragged end of the selection to the line of `column` level with the pointer.
 * Over code that cannot be selected, Chrome moves it to the first or the last line of the column.
 */
export function followPointer(
  root: ShadowRoot,
  column: Column,
  pane: DOMRect,
  pointer: { x: number; y: number },
): void {
  const selection = document.getSelection();
  const [range] = selection?.getComposedRanges({ shadowRoots: [root] }) ?? [];
  if (!selection || range === undefined || column === "unified") return;
  const y = clamp(pointer.y, pane.top + 1, pane.bottom - 1);
  const distance = ({ top, bottom }: DOMRect) => Math.max(top - y, y - bottom, 0);
  const [nearest] = listRows(root, column)
    .map((row) => ({ row, rect: row.getBoundingClientRect() }))
    .sort((a, b) => distance(a.rect) - distance(b.rect));
  if (nearest === undefined) return;
  const { row, rect } = nearest;
  const { left, right } = findVisibleSides(row, rect);
  if (pointer.x >= left && pointer.x <= right && pointer.y >= rect.top && pointer.y <= rect.bottom) return;
  const caret = document.caretPositionFromPoint(
    clamp(pointer.x, left + 1, right - 1),
    clamp(y, rect.top + 1, rect.bottom - 1),
    { shadowRoots: [root] },
  );
  const [base, offset] =
    selection.direction === "backward"
      ? [range.endContainer, range.endOffset]
      : [range.startContainer, range.startOffset];
  if (caret === null || !row.contains(caret.offsetNode) || findColumn(base) !== column) return;
  selection.setBaseAndExtent(base, offset, caret.offsetNode, caret.offset);
}

/** A column without line wrapping scrolls sideways and hides a part of its rows. */
function findVisibleSides(row: Element, { left, right }: DOMRect): { left: number; right: number } {
  const code = row.closest("[data-code]")?.getBoundingClientRect();
  if (!code?.width) return { left, right };
  return { left: Math.max(left, code.left), right: Math.min(right, code.right) };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function readRowIndex(row: Element): number {
  return Number.parseInt(row.getAttribute("data-line-index") ?? "", 10);
}

/**
 * Reads the browser's selection inside the column of a diff where it begins; the rest of it is left out.
 * An end of `known` whose row is not in the page any more keeps its place.
 */
export function readSpan(root: ShadowRoot, known: CodeSpan | null = null): CodeSpan | null {
  const range = findRange(root);
  if (range === null) return null;
  const isBackward = document.getSelection()?.direction === "backward";
  const { startContainer, endContainer } = range;
  const column = isBackward
    ? (findColumn(endContainer) ?? findColumn(startContainer))
    : (findColumn(startContainer) ?? findColumn(endContainer));
  if (column === null) return null;
  const all = listRows(root, column);
  const rows = all.filter((row) => range.intersectsNode(row));
  const [first, last] = [rows[0], rows.at(-1)];
  const start = first && toPoint(first, measureUpTo(first, startContainer, range.startOffset) ?? 0);
  const end = last && toPoint(last, measureUpTo(last, endContainer, range.endOffset) ?? readText(last).length);
  if (!start || !end) return null;
  const isStartDropped = known !== null && first === all[0] && known.start.row < start.row;
  const isEndDropped = known !== null && last === all.at(-1) && known.end.row > end.row;
  return {
    column,
    start: isStartDropped ? known.start : start,
    end: isEndDropped ? known.end : end,
    isBackward,
  };
}

/** Selects the part of a span that is in the page; false when none of it is. */
export function selectSpan(root: ShadowRoot, span: CodeSpan): boolean {
  const { start, end, isBackward } = span;
  const rows = listSpanRows(root, span);
  const [first, last] = [rows[0], rows.at(-1)];
  if (first === undefined || last === undefined) return false;
  const from = findText(first, readRowIndex(first) === start.row ? start.offset : 0);
  const to = findText(last, readRowIndex(last) === end.row ? end.offset : readText(last).length);
  const [base, extent] = isBackward ? [to, from] : [from, to];
  document.getSelection()?.setBaseAndExtent(base.node, base.offset, extent.node, extent.offset);
  return true;
}

/** Null when nothing but spaces is selected. Ends without selected text are left out. */
export function readSelectedCode(root: ShadowRoot, span: CodeSpan): SelectedCode | null {
  const { column, start, end } = span;
  const rows = listSpanRows(root, span)
    .map((row) => {
      const index = readRowIndex(row);
      const text = readText(row);
      const part = text.slice(index === start.row ? start.offset : 0, index === end.row ? end.offset : undefined);
      return { row, whole: text.trim(), part: part.trim() };
    })
    .filter(({ part }) => part !== "");
  const [first, last] = [rows[0], rows.at(-1)];
  if (first === undefined || last === undefined) return null;
  const isInPage = (point: CodePoint) => listRows(root, column).some((row) => readRowIndex(row) === point.row);
  const from = isInPage(start) ? toPoint(first.row, 0) : start;
  const to = isInPage(end) ? toPoint(last.row, 0) : end;
  if (from === null || to === null) return null;
  return {
    column,
    lines: { start: from.line, side: from.side, end: to.line, endSide: to.side },
    fragment: from.row === to.row && first.part !== first.whole ? first.part : null,
  };
}

function findColumn(node: Node): Column | null {
  const element = node instanceof Element ? node : node.parentElement;
  const code = element?.closest("[data-code]");
  if (!code) return null;
  if (code.hasAttribute("data-unified")) return "unified";
  return code.hasAttribute("data-deletions") ? "deletions" : "additions";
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
