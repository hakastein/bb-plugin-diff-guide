import type { ReadingSpot } from "../components/scroll-anchor";
import type { Layout } from "./line-layout";

export interface SpotLayout extends Layout {
  lineHeight: number;
  breaksOf(row: number): readonly number[];
}

/** The first entry that begins from `y` down to `limit`; when a long line covers all of that, its first screen line there. */
export function findSpot(layout: SpotLayout, y: number, limit: number): { spot: ReadingSpot; top: number } | null {
  return null;
}

export function findSpotTop(layout: SpotLayout, spot: ReadingSpot): number | null {
  return null;
}
