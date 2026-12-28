export interface FileSectionRect {
  path: string;
  /** Distance from the scroller's top edge in px. */
  bottom: number;
}

export const ACTIVE_EDGE_TOLERANCE = 1;

export function findActiveFile(sections: readonly FileSectionRect[], tolerance = ACTIVE_EDGE_TOLERANCE): string | null {
  if (sections.length === 0) return null;
  return (sections.find(({ bottom }) => bottom > tolerance) ?? sections.at(-1)!).path;
}
