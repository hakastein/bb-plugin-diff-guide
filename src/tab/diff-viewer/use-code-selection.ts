import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { useEventListener } from "usehooks-ts";
import { isInSelectionMenu, type SelectionAnchor } from "../components/selection-menu";
import { readSelectedCode, readSpanText, type CodeSpan, type Column, type SelectedCode } from "../diff/code-span";
import type { DiffItem } from "../diff/diff-items";
import type { FileDiff } from "../diff/file-diff";
import { followPointer, listLineElements, readRowOf, readSpan, selectSpan } from "./dom-selection";
import { findColumnAt } from "./use-side-scroll";

export interface CodeSelection extends SelectedCode {
  anchor: SelectionAnchor;
  /** The side of the anchor that is free of the selected code. */
  side: "top" | "bottom";
}

interface CodeSelectionInput {
  root: RefObject<HTMLElement>;
  scroller: HTMLElement;
  diff: FileDiff;
  items: readonly DiffItem[];
  columns: readonly Column[];
  /** Receives the rows with the ends of the selection. */
  pinned: RefObject<readonly number[]>;
  /** Tells whether the column moved. */
  scrollBy(column: Column, distance: number): boolean;
  onSelect(selection: CodeSelection | null): void;
}

/** A shorter way down is a selection within one line. */
const DRAG_THRESHOLD = 6;
const MAX_SIDE_STEP = 24;

/** Follows the code the reader selects. The selection outlives a new drawing of its lines. */
export function useCodeSelection(input: CodeSelectionInput): void {
  const { root, scroller, diff, items, columns, pinned, scrollBy, onSelect } = input;
  const page = useRef(document);
  const span = useRef<CodeSpan | null>(null);
  const drag = useRef<{ column: Column; startY: number; pointer: DOMPointReadOnly | null } | null>(null);
  const column = useRef<Column | null>(null);
  const frames = useRef({ release: 0, side: 0 });

  const setSpan = (next: CodeSpan | null) => {
    span.current = next;
    pinned.current = next ? [next.start.row, next.end.row] : [];
  };
  const follow = () => {
    if (drag.current?.pointer) {
      followPointer(root.current, drag.current.column, scroller.getBoundingClientRect(), drag.current.pointer);
    }
  };
  const scrollAtEdge = () => {
    const { column: dragged, pointer } = drag.current ?? {};
    if (!dragged || !pointer || span.current === null) return;
    const cell = listLineElements(root.current, dragged)[0]?.closest(".diff-code")?.getBoundingClientRect();
    if (cell === undefined) return;
    const beyond = Math.min(pointer.x - cell.left, 0) || Math.max(pointer.x - cell.right, 0);
    const step = Math.max(-MAX_SIDE_STEP, Math.min(beyond, MAX_SIDE_STEP));
    if (step === 0 || !scrollBy(dragged, step)) return;
    follow();
    frames.current.side = requestAnimationFrame(scrollAtEdge);
  };

  useEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || isInSelectionMenu(event)) return;
      onSelect(null);
      const target = event.target instanceof Element && root.current.contains(event.target) ? event.target : null;
      const isInNote = target !== null && target.closest(".diff-note") !== null;
      if (isInNote) {
        // We drop the selected column, because notes cannot be selected while a column of code is.
        column.current = null;
        delete root.current.dataset.selecting;
      }
      const pressed = target && !isInNote ? findColumnAt(root.current, columns, event.clientX) : null;
      if (pressed && !event.shiftKey) {
        column.current = pressed;
        root.current.dataset.selecting = pressed;
      }
      drag.current = pressed && { column: column.current ?? pressed, startY: event.clientY, pointer: null };
      if (!event.shiftKey) setSpan(null);
    },
    page,
    true,
  );
  useEventListener(
    "pointermove",
    ({ buttons, clientX, clientY }) => {
      if (drag.current === null || buttons !== 1) return;
      drag.current.pointer = new DOMPointReadOnly(clientX, clientY);
      cancelAnimationFrame(frames.current.side);
      frames.current.side = requestAnimationFrame(scrollAtEdge);
    },
    page,
    true,
  );
  useEventListener(
    "pointerup",
    (event) => {
      const released = drag.current;
      if (event.button !== 0 || released === null) return;
      cancelAnimationFrame(frames.current.side);
      cancelAnimationFrame(frames.current.release);
      // The browser finishes the selection after this event.
      frames.current.release = requestAnimationFrame(() => {
        follow();
        drag.current = null;
        setSpan(readSpan(root.current, released.column));
        const code = span.current && readSelectedCode(diff, items, span.current);
        const anchor = span.current && createAnchor(root.current, span.current, event);
        const side = event.clientY - released.startY > DRAG_THRESHOLD ? "bottom" : "top";
        onSelect(code && anchor && { ...code, anchor, side });
      });
    },
    page,
    true,
  );
  useEventListener(
    "selectionchange",
    () => {
      follow();
      const had = span.current !== null;
      setSpan(column.current && readSpan(root.current, column.current));
      if (had && span.current === null) onSelect(null);
    },
    page,
  );
  // Lines between the ends may be out of the page, and cells would be copied with tabs.
  useEventListener(
    "copy",
    (event) => {
      if (span.current === null || !event.clipboardData) return;
      event.clipboardData.setData("text/plain", readSpanText(diff, items, span.current));
      event.preventDefault();
    },
    page,
  );

  useLayoutEffect(() => {
    // Drawing a line anew leaves the selection in the viewer; anything else that moves it is meant.
    if (span.current === null || !root.current.contains(document.getSelection()?.anchorNode ?? null)) return;
    const now = readSpan(root.current, span.current.column);
    if (JSON.stringify(now) !== JSON.stringify(span.current)) selectSpan(root.current, span.current);
  });
  useEffect(() => {
    const { current } = frames;
    return () => {
      cancelAnimationFrame(current.release);
      cancelAnimationFrame(current.side);
    };
  }, []);
}

/** The point of the line at the released end that is closest to the pointer. */
function createAnchor(root: HTMLElement, span: CodeSpan, pointer: { clientX: number; clientY: number }) {
  const { row } = span.isBackward ? span.start : span.end;
  const findRect = () =>
    listLineElements(root, span.column)
      .find((line) => readRowOf(line) === row)
      ?.closest(".diff-code")
      ?.getBoundingClientRect();
  const rect = findRect();
  if (rect === undefined) return null;
  const dx = pointer.clientX - rect.x;
  const dy = Math.min(Math.max(pointer.clientY - rect.y, 0), rect.height);
  return {
    contextElement: root,
    getBoundingClientRect() {
      const now = findRect();
      return now ? new DOMRect(now.x + dx, now.y + dy, 0, 0) : OUT_OF_VIEW;
    },
  } satisfies SelectionAnchor;
}

const OUT_OF_VIEW = new DOMRect(0, -10_000, 0, 0);
