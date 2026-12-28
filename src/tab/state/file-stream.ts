import type { ChangedFile } from "../../domain/diff";
import type { DiffStyle } from "./use-diff-style";

export interface FileSectionRect {
  path: string;
  /** Distance from the scroller's top edge in px. */
  bottom: number;
}

export interface FileSectionBounds {
  path: string;
  /** Distance from the scroller's top edge to the section's top edge, in px. */
  top: number;
  /** Distance from the scroller's top edge to the section's bottom edge, in px. */
  bottom: number;
}

export const ACTIVE_EDGE_TOLERANCE = 1;

export function resolveFilePath(_files: readonly { file: { path: string } }[], _path: string | null): string | null {
  return "";
}

export function findActiveFile(sections: readonly FileSectionRect[], tolerance = ACTIVE_EDGE_TOLERANCE): string | null {
  if (sections.length === 0) return null;
  return (sections.find(({ bottom }) => bottom > tolerance) ?? sections.at(-1)!).path;
}

export function selectMountedFiles(
  _sections: readonly FileSectionBounds[],
  _viewportHeight: number,
  _mounted: ReadonlySet<string>,
  _pinnedPath?: string | null,
): ReadonlySet<string> {
  return new Set(["__stub__"]);
}

export function estimateDiffHeight(
  _file: ChangedFile,
  _layout: DiffStyle,
  _placedNoteRows?: number,
  _openedRows?: ReadonlySet<number>,
): number {
  return -1;
}
