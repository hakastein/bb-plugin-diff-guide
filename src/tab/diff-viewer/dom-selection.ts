import type { CodeSpan, Column } from "../diff/code-span";

export function listLineElements(root: HTMLElement, column: Column): HTMLElement[] {
  const side = column === "unified" ? "" : `[data-side="${column}"]`;
  return [...root.querySelectorAll<HTMLElement>(`.diff-code-line${side}`)];
}

export function readRowOf(line: HTMLElement): number {
  return Number(line.dataset.row);
}

/** Reads the browser's selection that begins in the code of a column; the part of it outside the column is left out. */
export function readSpan(root: HTMLElement, column: Column): CodeSpan | null {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || !root.contains(selection.anchorNode)) return null;
  const range = selection.getRangeAt(0);
  const lines = listLineElements(root, column).filter((line) => range.intersectsNode(line));
  const [first, last] = [lines[0], lines.at(-1)];
  if (first === undefined || last === undefined) return null;
  const isBackward = selection.direction === "backward";
  return {
    column,
    start: { row: readRowOf(first), offset: measureUpTo(first, range.startContainer, range.startOffset) ?? 0 },
    end: {
      row: readRowOf(last),
      offset: measureUpTo(last, range.endContainer, range.endOffset) ?? last.textContent.length,
    },
    isBackward,
  };
}

/** Selects a span again after its lines were drawn anew. */
export function selectSpan(root: HTMLElement, { column, start, end, isBackward }: CodeSpan): void {
  const lines = listLineElements(root, column);
  const first = lines.find((line) => readRowOf(line) === start.row);
  const last = lines.find((line) => readRowOf(line) === end.row);
  if (first === undefined || last === undefined) return;
  const from = findText(first, start.offset);
  const to = findText(last, end.offset);
  const [base, extent] = isBackward ? [to, from] : [from, to];
  document.getSelection()?.setBaseAndExtent(base.node, base.offset, extent.node, extent.offset);
}

/**
 * Moves the dragged end of the selection to the line of `column` level with the pointer.
 * Over code that cannot be selected, Chrome moves it to the first or the last line of the column.
 */
export function followPointer(root: HTMLElement, column: Column, pane: DOMRect, pointer: DOMPointReadOnly): void {
  const selection = document.getSelection();
  const base = selection?.anchorNode;
  if (!selection || !base || column === "unified" || !root.contains(base)) return;
  const y = clamp(pointer.y, pane.top + 1, pane.bottom - 1);
  const distance = ({ top, bottom }: DOMRect) => Math.max(top - y, y - bottom, 0);
  const [nearest] = listLineElements(root, column)
    .map((line) => ({ line, rect: line.closest(".diff-code")!.getBoundingClientRect() }))
    .sort((a, b) => distance(a.rect) - distance(b.rect));
  if (nearest === undefined) return;
  const { line, rect } = nearest;
  if (pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom) return;
  const caret = document.caretPositionFromPoint(
    clamp(pointer.x, rect.left + 1, rect.right - 1),
    clamp(y, rect.top + 1, rect.bottom - 1),
  );
  if (caret === null || !line.contains(caret.offsetNode)) return;
  selection.setBaseAndExtent(base, selection.anchorOffset, caret.offsetNode, caret.offset);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Characters of a line before a position in the page; null when the position is outside the line. */
function measureUpTo(line: HTMLElement, node: Node, offset: number): number | null {
  if (!line.contains(node)) return null;
  const before = document.createRange();
  before.selectNodeContents(line);
  before.setEnd(node, offset);
  return before.toString().length;
}

function findText(line: HTMLElement, offset: number): { node: Node; offset: number } {
  const texts = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  let left = offset;
  for (let node = texts.nextNode(); node !== null; node = texts.nextNode()) {
    const { length } = node as Text;
    if (left <= length) return { node, offset: left };
    left -= length;
  }
  return { node: line, offset: line.childNodes.length };
}
