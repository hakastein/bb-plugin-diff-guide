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
export const QUIET_FRAMES = 3;
export const MAX_JUMPS = 40;

export function hasWidthChanged(_committed: LayoutSnapshot | null, _width: number): boolean {
  return false;
}

export function reconcileReadingPlace(state: ReadingPlaceState, _commit: ReadingPlaceCommit): ReadingPlaceState {
  return state;
}

export function recordReadingPlace(
  state: ReadingPlaceState,
  _width: number,
  _read: () => RowAnchor | null,
): ReadingPlaceState {
  return state;
}

export function computeScrollDelta(_pending: PendingAnchor, _drift: number | null): number | null {
  return null;
}

export function advancePendingAnchor(_pending: PendingAnchor, _moved: number): PendingAnchor | null {
  return null;
}
