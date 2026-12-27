import { useLayoutEffect, useRef, type RefObject } from "react";
import { useVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import { findSegment, type Segment } from "./screen-lines";

interface WindowInput {
  root: RefObject<HTMLElement>;
  scroller: HTMLElement;
  segments: readonly Segment[];
  lineHeight: number;
  isWrapped: boolean;
  /** Rows that stay in the page wherever the reader scrolls. */
  pinned: RefObject<readonly number[]>;
}

/** A segment in the page, or the empty space instead of the segments between two of them. */
export type Shown = { index: number } | { gap: number; before: number };

const MAX_WHOLE = 8;
export const FOLD_HEIGHT = 48;

export function useWindow({ root, scroller, segments, lineHeight, isWrapped, pinned }: WindowInput) {
  const isWindowed = segments.length > MAX_WHOLE;
  const measureTop = () => root.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  const unwindowedHeights = useRef(new Map<string, number>());
  const prefixHeights = useRef(new Map<string, number>());
  const latestSegments = useRef(segments);
  const prevFirstMounted = useRef(0);

  const virtualizer = useVirtualizer<HTMLElement, HTMLElement, string>({
    enabled: isWindowed,
    count: segments.length,
    getScrollElement: () => scroller,
    initialRect: { width: 0, height: scroller.clientHeight },
    initialOffset: () => (root.current ? Math.max(0, -measureTop()) : 0),
    initialMeasurementsCache: isWindowed
      ? buildInitialMeasurements(segments, unwindowedHeights.current, lineHeight)
      : [],
    // Keep at least the last measured height for the same segment start so opening a fold into a wrapped segment does not underestimate and evict it.
    estimateSize: (index) => estimateSegmentHeight(segments[index]!, lineHeight, prefixHeights.current),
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

  useLayoutEffect(() => {
    // In a flow-laid-out table, only segments emerging from the top gap or cached segments completely above the viewport shift visible rows.
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) => {
      const scrollOffset = instance.scrollOffset ?? 0;
      if (item.index < prevFirstMounted.current) return item.start < scrollOffset;
      if (!instance.itemSizeCache.has(item.key)) return false;
      return item.end <= scrollOffset;
    };
  }, [virtualizer]);

  useLayoutEffect(() => {
    prefixHeights.current.clear();
    virtualizer.measure();
  }, [virtualizer, isWrapped]);

  useLayoutEffect(() => {
    if (isWindowed) return;
    const observer = new ResizeObserver(() => {
      recordSegmentHeights(root.current, latestSegments.current, unwindowedHeights.current, prefixHeights.current);
    });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [isWindowed]);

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
    latestSegments.current = segments;
    if (!isWindowed) {
      prevFirstMounted.current = 0;
      recordSegmentHeights(root.current, segments, unwindowedHeights.current, prefixHeights.current);
      return;
    }
    unwindowedHeights.current.clear();
    virtualizer.measureElement(null);
    // The viewer library takes no refs: its bodies come in the order of `shown`.
    const bodies = root.current.querySelector("table")?.tBodies ?? [];
    const isVisible = root.current.clientWidth > 0;
    for (const [place, body] of [...bodies].entries()) {
      const part = shown[place];
      if (part === undefined || !("index" in part)) continue;
      body.dataset.index = String(part.index);
      virtualizer.measureElement(body);
      if (!isVisible) continue;
      const segment = segments[part.index];
      const prefix = segment !== undefined ? segmentPrefix(segment.key) : null;
      if (prefix !== null) prefixHeights.current.set(prefix, Math.round(body.getBoundingClientRect().height));
    }
    const firstMounted = shown.find((part): part is { index: number } => "index" in part)?.index;
    if (firstMounted !== undefined) prevFirstMounted.current = firstMounted;
  });

  const locateRow = (row: number): number | null => {
    const place = findSegment(segments, row);
    if (place === null) return null;
    // Skip measurementsCache when not windowed because it can retain stale heights from an earlier windowed state.
    const start = isWindowed
      ? (virtualizer.measurementsCache[place.segment]?.start ?? sumEstimates(segments, place.segment, lineHeight))
      : sumEstimates(segments, place.segment, lineHeight);
    return start + place.line * lineHeight;
  };

  return { shown, isWindowed, locateRow };
}

function recordSegmentHeights(
  root: HTMLElement,
  segments: readonly Segment[],
  heights: Map<string, number>,
  prefixHeights: Map<string, number>,
): void {
  // Skip hidden tabs so display: none never overwrites measured heights with 0.
  if (root.clientWidth === 0) return;
  heights.clear();
  const bodies = root.querySelector("table")?.tBodies ?? [];
  for (const [index, body] of [...bodies].entries()) {
    const segment = segments[index];
    if (segment === undefined) continue;
    const height = Math.round(body.getBoundingClientRect().height);
    heights.set(segment.key, height);
    const prefix = segmentPrefix(segment.key);
    if (prefix !== null) prefixHeights.set(prefix, height);
  }
}

function estimateSegmentHeight(
  segment: Segment,
  lineHeight: number,
  prefixHeights: ReadonlyMap<string, number>,
): number {
  const base = estimateHeight(segment, lineHeight);
  const prefix = segmentPrefix(segment.key);
  return prefix !== null ? Math.max(base, prefixHeights.get(prefix) ?? 0) : base;
}

function segmentPrefix(key: string): string | null {
  const dash = key.indexOf("-");
  return dash === -1 ? null : key.slice(0, dash);
}

function buildInitialMeasurements(
  segments: readonly Segment[],
  heights: ReadonlyMap<string, number>,
  lineHeight: number,
): VirtualItem<string>[] {
  if (heights.size === 0) return [];
  const items: VirtualItem<string>[] = [];
  let start = 0;
  for (const [index, segment] of segments.entries()) {
    const measured = heights.get(segment.key);
    const size = measured ?? estimateHeight(segment, lineHeight);
    if (measured !== undefined) items.push({ index, key: segment.key, start, size, end: start + size, lane: 0 });
    start += size;
  }
  return items;
}

function sumEstimates(segments: readonly Segment[], before: number, lineHeight: number): number {
  let height = 0;
  for (let index = 0; index < before; index++) {
    height += estimateHeight(segments[index]!, lineHeight);
  }
  return height;
}

function estimateHeight(segment: Segment, lineHeight: number): number {
  return "fold" in segment ? FOLD_HEIGHT : segment.lines.length * lineHeight;
}
