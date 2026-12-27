import { useLayoutEffect, useRef, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { findSegment, type Segment } from "./screen-lines";

export interface RowAnchor {
  row: number;
  top: number;
}

interface WindowInput {
  root: RefObject<HTMLElement>;
  scroller: HTMLElement;
  segments: readonly Segment[];
  lineHeight: number;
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
const MAX_JUMPS = 10;

export function useWindow({ root, scroller, segments, lineHeight, isWrapped, pinned, anchor }: WindowInput) {
  const isWindowed = segments.length > MAX_WHOLE;
  const measureTop = () => root.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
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

  const pending = useRef(anchor && { ...anchor, jumps: 0 });
  useLayoutEffect(() => {
    const jump = pending.current;
    if (jump === null) return;
    const row = root.current.querySelector(`[data-row="${jump.row}"]`);
    const place = findSegment(segments, jump.row);
    if (row || place === null || ++jump.jumps > MAX_JUMPS) pending.current = null;
    if (row) scroller.scrollTop += row.getBoundingClientRect().top - jump.top;
    else if (place) {
      const start = virtualizer.measurementsCache[place.segment]?.start ?? 0;
      scroller.scrollTop += root.current.getBoundingClientRect().top + start + place.line * lineHeight - jump.top;
    }
  });

  return { shown, isWindowed };
}

function estimateHeight(segment: Segment, lineHeight: number): number {
  return "fold" in segment ? FOLD_HEIGHT : segment.lines.length * lineHeight;
}
