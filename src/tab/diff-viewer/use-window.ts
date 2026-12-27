import { useLayoutEffect, useReducer, useRef, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { DiffStyle } from "../state/use-diff-style";
import { findSegment, type Segment } from "./screen-lines";

export interface RowAnchor {
  row: number;
  top: number;
}

interface ScreenAnchor {
  row: number;
  /** Distance from the scroller's top edge, so wrapping headers above the scroller do not shift the target. */
  offset: number;
}

interface PendingAnchor extends ScreenAnchor {
  jumps: number;
  quiet: number;
}

interface WindowInput {
  root: RefObject<HTMLElement>;
  scroller: HTMLElement;
  segments: readonly Segment[];
  lineHeight: number;
  layout: DiffStyle;
  isWrapped: boolean;
  /** Rows that stay in the page wherever the reader scrolls. */
  pinned: RefObject<readonly number[]>;
  /** The place a row has when the diff appears. */
  anchor: RowAnchor | null;
}

/** A segment in the page, or the empty space instead of the segments between two of them. */
export type Shown = { index: number } | { gap: number; before: number };

const MAX_WHOLE = 8;
export const FOLD_HEIGHT = 48;
const MAX_JUMPS = 40;
/** Enough consecutive quiet frames for resize observers and scroll events after a layout change to settle. */
const QUIET_FRAMES = 3;

export function useWindow({ root, scroller, segments, lineHeight, layout, isWrapped, pinned, anchor }: WindowInput) {
  const isWindowed = segments.length > MAX_WHOLE;
  const measureTop = () => root.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  const pending = useRef<PendingAnchor | null>(null);
  const initialized = useRef(false);
  if (!initialized.current) {
    initialized.current = true;
    if (anchor) {
      pending.current = {
        row: anchor.row,
        offset: anchor.top - scroller.getBoundingClientRect().top,
        jumps: 0,
        quiet: 0,
      };
    }
  }
  const reading = useRef<ScreenAnchor | null>(null);
  const lastWidth = useRef(0);
  const frame = useRef(0);
  const [, redraw] = useReducer((count: number) => count + 1, 0);

  const preservePlace = () => {
    if (pending.current !== null) {
      pending.current.jumps = 0;
      pending.current.quiet = 0;
    } else if (reading.current !== null) {
      pending.current = { ...reading.current, jumps: 0, quiet: 0 };
    }
  };
  const remember = () => {
    if (pending.current !== null) return;
    const width = root.current.clientWidth;
    if (width === 0 || (lastWidth.current > 0 && width !== lastWidth.current)) return;
    reading.current = findReadingRow(root.current, scroller);
  };
  const syncWidth = () => {
    const width = root.current.clientWidth;
    if (width === 0 || width === lastWidth.current) return false;
    const hadWidth = lastWidth.current > 0;
    lastWidth.current = width;
    if (hadWidth) preservePlace();
    return hadWidth;
  };

  const virtualizer = useVirtualizer<HTMLElement, HTMLElement>({
    enabled: isWindowed,
    count: segments.length,
    getScrollElement: () => scroller,
    initialRect: { width: 0, height: scroller.clientHeight },
    estimateSize: (index) => estimateHeight(segments[index]!, lineHeight),
    getItemKey: (index) => segments[index]!.key,
    overscan: 1,
    // The offset is that of this diff: the page scrolls more than one.
    observeElementOffset(_, report) {
      const update = () => report(Math.max(0, -measureTop()), false);
      update();
      scroller.addEventListener("scroll", update, { passive: true });
      const observer = new ResizeObserver(update);
      if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
      return () => {
        scroller.removeEventListener("scroll", update);
        observer.disconnect();
      };
    },
    // The virtualizer also calls this without a change of height, when it gets the scroll element.
    scrollToFn(offset, { adjustments }) {
      if (adjustments !== undefined) scroller.scrollTop += measureTop() + offset + adjustments;
    },
    rangeExtractor({ startIndex, endIndex, overscan, count }) {
      const shown = new Set((pinned.current ?? []).flatMap((row) => findSegment(segments, row)?.segment ?? []));
      const last = Math.min(count - 1, endIndex + overscan);
      for (let index = Math.max(0, startIndex - overscan); index <= last; index++) shown.add(index);
      return [...shown].sort((a, b) => a - b);
    },
  });

  useLayoutEffect(() => virtualizer.measure(), [virtualizer, isWrapped]);
  useLayoutEffect(() => {
    lastWidth.current = root.current.clientWidth;
    const observer = new ResizeObserver(() => {
      if (syncWidth()) redraw();
    });
    observer.observe(root.current);
    const onScroll = () => remember();
    const cancel = () => {
      pending.current = null;
      cancelAnimationFrame(frame.current);
    };
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY !== 0 && !event.shiftKey) cancel();
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("wheel", onWheel, { passive: true });
    scroller.addEventListener("touchstart", cancel, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("touchstart", cancel);
      cancelAnimationFrame(frame.current);
    };
  }, [scroller]);
  useLayoutEffect(preservePlace, [layout, isWrapped]);

  const shown: Shown[] = [];
  if (isWindowed) {
    let end = 0;
    for (const item of virtualizer.getVirtualItems()) {
      if (item.index >= segments.length) continue;
      if (item.start > end) shown.push({ gap: item.start - end, before: item.index });
      shown.push({ index: item.index });
      end = item.end;
    }
    const rest = virtualizer.getTotalSize() - end;
    if (rest > 0) shown.push({ gap: rest, before: segments.length });
  } else {
    shown.push(...segments.keys().map((index) => ({ index })));
  }

  useLayoutEffect(() => {
    if (!isWindowed) return;
    virtualizer.measureElement(null);
    // The viewer library takes no refs: its bodies come in the order of `shown`.
    const bodies = root.current.querySelector("table")?.tBodies ?? [];
    for (const [place, body] of [...bodies].entries()) {
      const part = shown[place];
      if (part === undefined || !("index" in part)) continue;
      body.dataset.index = String(part.index);
      virtualizer.measureElement(body);
    }
  });

  useLayoutEffect(() => {
    // Another observer can trigger a render after a resize before ours runs, so sync width before jumping.
    syncWidth();
    const jump = pending.current;
    if (jump === null) return;
    const place = findSegment(segments, jump.row);
    if (place === null || ++jump.jumps > MAX_JUMPS) {
      pending.current = null;
      return;
    }
    const edge = scroller.getBoundingClientRect().top;
    const row = root.current.querySelector(`[data-row="${jump.row}"]`);
    const before = scroller.scrollTop;
    if (row) {
      const drift = row.getBoundingClientRect().top - edge - jump.offset;
      if (Math.abs(drift) >= 1) scroller.scrollTop += drift;
      const moved = Math.abs(scroller.scrollTop - before);
      jump.quiet = Math.abs(drift) < 1 || moved < 0.5 ? jump.quiet + 1 : 0;
    } else {
      const start = virtualizer.measurementsCache[place.segment]?.start ?? 0;
      scroller.scrollTop += measureTop() + start + place.line * lineHeight - jump.offset;
      const moved = Math.abs(scroller.scrollTop - before);
      jump.quiet = moved < 0.5 ? jump.quiet + 1 : 0;
    }
    if (jump.quiet >= QUIET_FRAMES) {
      pending.current = null;
    } else {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => redraw());
    }
  });

  useLayoutEffect(remember);

  return { shown, isWindowed };
}

function findReadingRow(root: HTMLElement, scroller: HTMLElement): ScreenAnchor | null {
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

function findVisibleRow(root: HTMLElement, edge: number, scrollerBottom: number): ScreenAnchor | null {
  let fallback: ScreenAnchor | null = null;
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

function estimateHeight(segment: Segment, lineHeight: number): number {
  return "fold" in segment ? FOLD_HEIGHT : segment.lines.length * lineHeight;
}
