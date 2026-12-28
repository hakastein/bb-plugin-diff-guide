export interface FileSectionRect {
  path: string;
  /** Distance from the scroller's top edge in px. */
  bottom: number;
}

export const ACTIVE_EDGE_TOLERANCE = 1;

export function findActiveFile(
  _sections: readonly FileSectionRect[],
  _tolerance = ACTIVE_EDGE_TOLERANCE,
): string | null {
  return "";
}
