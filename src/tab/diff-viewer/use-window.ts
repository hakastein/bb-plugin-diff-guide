import { useLayoutEffect, useRef, type RefObject } from "react";
import { useVirtualizer, type VirtualItem, type Virtualizer } from "@tanstack/react-virtual";
import { FOLD_HEIGHT } from "./line-layout";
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

interface MeasuredSegment {
  segment: Segment;
  height: number;
}

const MAX_WHOLE = 8;

export function useWindow({ root, scroller, segments, lineHeight, isWrapped, pinned }: WindowInput) {
  const isWindowed = segments.length > MAX_WHOLE;
  const measureTop = () => root.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  const heights = useRef(new SegmentHeightCache());

  const virtualizer = useVirtualizer<HTMLElement, HTMLElement, string>({
    enabled: isWindowed,
    count: segments.length,
    getScrollElement: () => scroller,
    initialRect: { width: 0, height: scroller.clientHeight },
    initialOffset: () => (root.current ? Math.max(0, -measureTop()) : 0),
    initialMeasurementsCache: isWindowed ? heights.current.initialMeasurements(segments, lineHeight) : [],
    // Keep at least the last measured height for the same segment start so opening a fold into a wrapped segment does not underestimate and evict it.
    estimateSize: (index) => heights.current.estimate(segments[index]!, lineHeight),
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
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) =>
      heights.current.shouldAdjustScroll(item, instance);
  }, [virtualizer]);

  useLayoutEffect(() => {
    heights.current.clearFloors();
    virtualizer.measure();
  }, [virtualizer, isWrapped]);

  useLayoutEffect(() => {
    if (isWindowed) return;
    const observer = new ResizeObserver(() => {
      heights.current.recordUnwindowed(readBodyHeights(root.current, segments));
    });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [isWindowed, segments]);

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
    if (!isWindowed) {
      heights.current.recordUnwindowed(readBodyHeights(root.current, segments));
      return;
    }
    registerMeasuredBodies(root.current, shown, virtualizer);
    const firstMounted = shown.find((part): part is { index: number } => "index" in part)?.index;
    // Update mounted range after measureElement so shouldAdjustScroll still compares against the previous commit.
    heights.current.recordWindowed(readBodyHeights(root.current, segments, shown), firstMounted);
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

class SegmentHeightCache {
  private readonly unwindowedHeights = new Map<string, number>();
  private readonly startHeights = new Map<string, number>();
  private prevFirstMounted = 0;

  estimate(segment: Segment, lineHeight: number): number {
    const base = estimateHeight(segment, lineHeight);
    return "startKey" in segment ? Math.max(base, this.startHeights.get(segment.startKey) ?? 0) : base;
  }

  initialMeasurements(segments: readonly Segment[], lineHeight: number): VirtualItem<string>[] {
    if (this.unwindowedHeights.size === 0) return [];
    const items: VirtualItem<string>[] = [];
    let start = 0;
    for (const [index, segment] of segments.entries()) {
      const measured = this.unwindowedHeights.get(segment.key);
      const size = measured ?? estimateHeight(segment, lineHeight);
      if (measured !== undefined) items.push({ index, key: segment.key, start, size, end: start + size, lane: 0 });
      start += size;
    }
    return items;
  }

  // In a flow-laid-out table, only segments emerging from the top gap or cached segments completely above the viewport shift visible rows.
  shouldAdjustScroll(item: VirtualItem<string>, instance: Virtualizer<HTMLElement, HTMLElement, string>): boolean {
    const scrollOffset = instance.scrollOffset ?? 0;
    if (item.index < this.prevFirstMounted) return item.start < scrollOffset;
    if (!instance.itemSizeCache.has(item.key)) return false;
    return item.end <= scrollOffset;
  }

  recordUnwindowed(measured: readonly MeasuredSegment[] | null): void {
    this.prevFirstMounted = 0;
    if (measured === null) return;
    this.unwindowedHeights.clear();
    for (const { segment, height } of measured) {
      this.unwindowedHeights.set(segment.key, height);
      if ("startKey" in segment) this.startHeights.set(segment.startKey, height);
    }
  }

  recordWindowed(measured: readonly MeasuredSegment[] | null, firstMounted: number | undefined): void {
    this.unwindowedHeights.clear();
    if (measured !== null) {
      for (const { segment, height } of measured) {
        if ("startKey" in segment) this.startHeights.set(segment.startKey, height);
      }
    }
    if (firstMounted !== undefined) this.prevFirstMounted = firstMounted;
  }

  clearFloors(): void {
    this.startHeights.clear();
  }
}

function registerMeasuredBodies(
  root: HTMLElement,
  shown: readonly Shown[],
  virtualizer: Virtualizer<HTMLElement, HTMLElement, string>,
): void {
  virtualizer.measureElement(null);
  // The viewer library takes no refs: its bodies come in the order of `shown`.
  const bodies = root.querySelector("table")?.tBodies ?? [];
  for (const [place, body] of [...bodies].entries()) {
    const index = segmentIndexAt(shown, place);
    if (index === null) continue;
    body.dataset.index = String(index);
    virtualizer.measureElement(body);
  }
}

function readBodyHeights(
  root: HTMLElement,
  segments: readonly Segment[],
  shown?: readonly Shown[],
): MeasuredSegment[] | null {
  // Skip hidden tabs so display: none never overwrites measured heights with 0.
  if (root.clientWidth === 0) return null;
  const bodies = root.querySelector("table")?.tBodies ?? [];
  const measured: MeasuredSegment[] = [];
  for (const [place, body] of [...bodies].entries()) {
    const index = shown ? segmentIndexAt(shown, place) : place;
    const segment = index !== null ? segments[index] : undefined;
    if (segment === undefined) continue;
    measured.push({ segment, height: Math.round(body.getBoundingClientRect().height) });
  }
  return measured;
}

function segmentIndexAt(shown: readonly Shown[], place: number): number | null {
  const part = shown[place];
  return part !== undefined && "index" in part ? part.index : null;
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
