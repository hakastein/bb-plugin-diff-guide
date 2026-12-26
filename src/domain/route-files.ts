import type { ChangedFile } from "./diff";
import type { Guide } from "./guide";
import type { FileLines } from "./read-lines";

export { selectFileLines, type FileLines } from "./read-lines";

/** Route of the changes that no step contains. */
export const UNPLACED = "";

export interface RouteFile extends FileLines {
  route: string;
}

export function listRouteFiles(guide: Guide, files: readonly ChangedFile[]): RouteFile[] {
  return [];
}

/** Distinct changed lines of the files. */
export function countDelta(items: readonly FileLines[]): { added: number; removed: number } {
  return { added: 0, removed: 0 };
}
