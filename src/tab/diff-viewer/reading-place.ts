import type { DiffStyle } from "../state/use-diff-style";

/** A row's vertical place: `offset` is its distance from the scroller's top edge. */
export interface RowAnchor {
  row: number;
  offset: number;
}

export interface PendingAnchor extends RowAnchor {
  jumps: number;
  quiet: number;
}

export interface LayoutSnapshot {
  layout: DiffStyle;
  isWrapped: boolean;
  width: number;
}

export interface ReadingPlaceState {
  pending: PendingAnchor | null;
  reading: RowAnchor | null;
  committed: LayoutSnapshot | null;
  anchor: RowAnchor | null;
}

export interface ReadingPlaceCommit extends LayoutSnapshot {
  anchor: RowAnchor | null;
}

export const DRIFT_TOLERANCE = 1;
export const SCROLL_EPSILON = 0.5;
/** Enough consecutive quiet frames for resize observers and scroll events after a layout change to settle. */
export const QUIET_FRAMES = 3;
export const MAX_JUMPS = 40;

export function hasWidthChanged(committed: LayoutSnapshot | null, width: number): boolean {
  return committed !== null && committed.width > 0 && width > 0 && width !== committed.width;
}

export function reconcileReadingPlace(state: ReadingPlaceState, commit: ReadingPlaceCommit): ReadingPlaceState {
  const { anchor, layout, isWrapped, width } = commit;
  if (state.committed === null) {
    return {
      ...state,
      pending: anchor ? startPending(anchor) : null,
      committed: { layout, isWrapped, width },
      anchor,
    };
  }
  const committed: LayoutSnapshot = {
    layout,
    isWrapped,
    // Keep the last measured width while the viewer is hidden, so showing it at the same width does not jump.
    width: width > 0 ? width : state.committed.width,
  };
  let pending = state.pending;
  if (anchor !== null && anchor !== state.anchor) {
    pending = startPending(anchor);
  } else if (
    layout !== state.committed.layout ||
    isWrapped !== state.committed.isWrapped ||
    hasWidthChanged(state.committed, width)
  ) {
    const target = state.pending ?? state.reading;
    pending = target ? startPending(target) : null;
  }
  return { ...state, pending, committed, anchor };
}

export function recordReadingPlace(
  state: ReadingPlaceState,
  width: number,
  read: () => RowAnchor | null,
): ReadingPlaceState {
  if (state.pending !== null || state.committed === null || width <= 0 || hasWidthChanged(state.committed, width)) {
    return state;
  }
  return { ...state, reading: read() };
}

export function computeScrollDelta(pending: PendingAnchor, drift: number | null): number | null {
  if (drift === null || pending.jumps >= MAX_JUMPS) return null;
  return Math.abs(drift) < DRIFT_TOLERANCE ? 0 : drift;
}

export function advancePendingAnchor(pending: PendingAnchor, moved: number): PendingAnchor | null {
  const jumps = pending.jumps + 1;
  const quiet = Math.abs(moved) < SCROLL_EPSILON ? pending.quiet + 1 : 0;
  if (quiet >= QUIET_FRAMES || jumps >= MAX_JUMPS) return null;
  return { ...pending, jumps, quiet };
}

function startPending({ row, offset }: RowAnchor): PendingAnchor {
  return { row, offset, jumps: 0, quiet: 0 };
}
