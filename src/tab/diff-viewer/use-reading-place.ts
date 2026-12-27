import { useLayoutEffect, useReducer, useRef, type RefObject } from "react";
import type { DiffStyle } from "../state/use-diff-style";
import {
  advancePendingAnchor,
  computeScrollDelta,
  hasWidthChanged,
  reconcileReadingPlace,
  recordReadingPlace,
  type ReadingPlaceState,
  type RowAnchor,
} from "./reading-place";

interface ReadingPlaceInput {
  root: RefObject<HTMLElement>;
  scroller: HTMLElement;
  anchor: RowAnchor | null;
  layout: DiffStyle;
  isWrapped: boolean;
  /** Estimated offset of a row from `root`'s top edge, provided by `useWindow` so its measurements run first. */
  locateRow(row: number): number | null;
}

const INITIAL_STATE: ReadingPlaceState = { pending: null, reading: null, committed: null, anchor: null };
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

/** Jumps to an explicit `anchor` and keeps the reader's topmost visible row across layout, wrapping and width changes. */
export function useReadingPlace({ root, scroller, anchor, layout, isWrapped, locateRow }: ReadingPlaceInput) {
  const state = useRef<ReadingPlaceState>(INITIAL_STATE);
  const frame = useRef(0);
  const [, redraw] = useReducer((count: number) => count + 1, 0);

  const record = () => {
    state.current = recordReadingPlace(state.current, root.current.clientWidth, () =>
      findReadingRow(root.current, scroller),
    );
  };

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      const width = root.current.clientWidth;
      const { committed } = state.current;
      if (hasWidthChanged(committed, width) || (committed !== null && committed.width === 0 && width > 0)) {
        redraw();
      }
    });
    observer.observe(root.current);

    // Cancel on explicit user inputs rather than scrollTop diffs, because virtualizer adjustments and clamping also move scrollTop while settling.
    const cancel = () => {
      if (state.current.pending !== null) state.current = { ...state.current, pending: null };
      cancelAnimationFrame(frame.current);
    };
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY !== 0 && !event.shiftKey) cancel();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (SCROLL_KEYS.has(event.key)) cancel();
    };

    scroller.addEventListener("scroll", record, { passive: true });
    scroller.addEventListener("wheel", onWheel, { passive: true });
    scroller.addEventListener("touchstart", cancel, { passive: true });
    scroller.addEventListener("pointerdown", cancel, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", record);
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("touchstart", cancel);
      scroller.removeEventListener("pointerdown", cancel);
      window.removeEventListener("keydown", onKeyDown);
      cancelAnimationFrame(frame.current);
    };
  }, [scroller]);

  useLayoutEffect(() => {
    state.current = reconcileReadingPlace(state.current, {
      anchor,
      layout,
      isWrapped,
      width: root.current.clientWidth,
    });

    const jump = state.current.pending;
    if (jump !== null) {
      const drift = measureDrift(root.current, scroller, jump, locateRow);
      const delta = computeScrollDelta(jump, drift);
      cancelAnimationFrame(frame.current);
      if (delta === null) {
        state.current = { ...state.current, pending: null };
      } else {
        const before = scroller.scrollTop;
        if (delta !== 0) scroller.scrollTop += delta;
        const next = advancePendingAnchor(jump, scroller.scrollTop - before);
        state.current = { ...state.current, pending: next };
        if (next !== null) {
          frame.current = requestAnimationFrame(() => redraw());
          return;
        }
      }
    }

    record();
  });
}

function measureDrift(
  root: HTMLElement,
  scroller: HTMLElement,
  jump: RowAnchor,
  locateRow: (row: number) => number | null,
): number | null {
  const edge = scroller.getBoundingClientRect().top;
  const line = root.querySelector(`[data-row="${jump.row}"]`);
  if (line !== null) return line.getBoundingClientRect().top - edge - jump.offset;
  const estimated = locateRow(jump.row);
  if (estimated === null) return null;
  return root.getBoundingClientRect().top - edge + estimated - jump.offset;
}

function findReadingRow(root: HTMLElement, scroller: HTMLElement): RowAnchor | null {
  const { top: edge, bottom: scrollerBottom, height } = scroller.getBoundingClientRect();
  if (height === 0) return null;
  const { top, bottom } = root.getBoundingClientRect();
  if (bottom <= edge || top >= scrollerBottom) return null;
  if (top >= edge && scroller.scrollTop <= 0) return null;
  const found = findVisibleRow(root, edge, scrollerBottom);
  if (found === null) return null;
  if (top < edge) return found;
  // Only the topmost viewer with a visible row owns the reading place, so sibling diffs do not fight over scrollTop.
  for (const viewer of scroller.querySelectorAll<HTMLElement>(".diff-viewer")) {
    if (viewer === root) return found;
    if (viewer.getBoundingClientRect().bottom > edge && findVisibleRow(viewer, edge, scrollerBottom) !== null) {
      return null;
    }
  }
  return null;
}

function findVisibleRow(root: HTMLElement, edge: number, scrollerBottom: number): RowAnchor | null {
  let fallback: RowAnchor | null = null;
  for (const body of root.querySelector("table")?.tBodies ?? []) {
    const bodyRect = body.getBoundingClientRect();
    if (bodyRect.bottom <= edge) continue;
    if (bodyRect.top >= scrollerBottom) break;
    for (const line of body.querySelectorAll<HTMLElement>("[data-row]")) {
      const place = line.getBoundingClientRect();
      if (place.bottom <= edge) continue;
      if (place.top >= scrollerBottom) break;
      if (place.top >= edge) return { row: Number(line.dataset.row), offset: place.top - edge };
      fallback ??= { row: Number(line.dataset.row), offset: place.top - edge };
    }
  }
  return fallback;
}
