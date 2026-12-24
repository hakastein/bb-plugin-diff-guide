import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  followPointer,
  holdSelectionIn,
  listRows,
  listSpanRows,
  readRowIndex,
  readSelectedCode,
  readSpan,
  selectSpan,
  type CodeSpan,
  type Column,
  type SelectedCode,
} from "./code-selection";

/** Marks the menu at the selection: a click in it leaves the selection as it is. */
export const SELECTION_MENU = "data-selection-menu";

/** Where the menu at the selection goes; it moves with the code. */
export interface SelectionAnchor {
  contextElement: Element;
  getBoundingClientRect(): DOMRect;
}

export interface CodeSelection extends SelectedCode {
  anchor: SelectionAnchor;
  /** The side of the anchor that is free of the selected code. */
  side: "top" | "bottom";
}

export interface CodeSelectionState {
  /** The code selected with the pointer; null while it is being selected and after it is dropped. */
  selection: CodeSelection | null;
  /** Selects the same code again after the viewer has written its rows. */
  restore(root: ShadowRoot): void;
  clear(): void;
}

/** Follows the text the reader selects in the diff inside a pane. */
export function useCodeSelection(pane: RefObject<HTMLElement | null>): CodeSelectionState {
  const span = useRef<CodeSpan | null>(null);
  const [selection, setSelection] = useState<CodeSelection | null>(null);

  const restore = useCallback((root: ShadowRoot) => {
    if (span.current !== null) selectSpan(root, span.current);
  }, []);
  const clear = useCallback(() => {
    span.current = null;
    setSelection(null);
    document.getSelection()?.removeAllRanges();
  }, []);

  useEffect(() => {
    let startY = 0;
    let frame = 0;
    let column: Column | null = null;
    let pointer: { x: number; y: number } | null = null;
    const follow = (root: ShadowRoot) => {
      if (column && pointer && pane.current) {
        followPointer(root, column, pane.current.getBoundingClientRect(), pointer);
      }
    };
    const findRoot = () => pane.current?.querySelector("diffs-container")?.shadowRoot ?? null;
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || isInMenu(event)) return;
      startY = event.clientY;
      setSelection(null);
      if (event.shiftKey) return;
      span.current = null;
      const root = findRoot();
      column = root && holdSelectionIn(root, event.composedPath()[0]);
    };
    const onPointerMove = ({ buttons, clientX: x, clientY: y }: PointerEvent) => {
      pointer = buttons === 1 ? { x, y } : null;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.button !== 0 || isInMenu(event)) return;
      const { clientX: x, clientY: y } = event;
      const side = y - startY > DRAG_THRESHOLD ? "bottom" : "top";
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = findRoot();
        if (root) follow(root);
        pointer = null;
        span.current = root && readSpan(root, span.current);
        const code = root && span.current && readSelectedCode(root, span.current);
        const anchor = root && span.current && createAnchor(root, span.current, { x, y });
        setSelection(code && anchor && { ...code, anchor, side });
      });
    };
    const onSelectionChange = () => {
      const root = findRoot();
      if (root) follow(root);
      const known = span.current;
      span.current = root && readSpan(root, known);
      if (span.current !== null) return;
      if (root && known && !isInPage(root, known)) span.current = known;
      else setSelection(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, [pane]);
  return { selection, restore, clear };
}

/** A shorter way down is a selection within one line. */
const DRAG_THRESHOLD = 6;

function isInMenu({ target }: Event): boolean {
  return target instanceof Element && target.closest(`[${SELECTION_MENU}]`) !== null;
}

function isInPage(root: ShadowRoot, span: CodeSpan): boolean {
  return listSpanRows(root, span).length > 0;
}

/** The point of the row at the released end that is closest to the pointer. */
function createAnchor(root: ShadowRoot, span: CodeSpan, pointer: { x: number; y: number }): SelectionAnchor | null {
  const index = span.isBackward ? span.start.row : span.end.row;
  const findRect = () =>
    listRows(root, span.column)
      .find((row) => readRowIndex(row) === index)
      ?.getBoundingClientRect();
  const rect = findRect();
  const contextElement = root.querySelector(`[data-code][data-${span.column}]`);
  if (rect === undefined || contextElement === null) return null;
  const dx = pointer.x - rect.x;
  const dy = Math.min(Math.max(pointer.y - rect.y, 0), rect.height);
  return {
    contextElement,
    getBoundingClientRect() {
      const now = findRect();
      return now ? new DOMRect(now.x + dx, now.y + dy, 0, 0) : OUT_OF_VIEW;
    },
  };
}

const OUT_OF_VIEW = new DOMRect(0, -10_000, 0, 0);
