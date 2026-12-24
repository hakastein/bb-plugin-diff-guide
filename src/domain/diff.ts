import type { LineRange } from "./line-range";

/** Removed lines, numbered on the old side; `after` is the new-side line they follow, 0 at the top. */
export interface RemovedRange extends LineRange {
  after: number;
}

export interface ChangedFile {
  path: string;
  oldPath: string | null;
  kind: "added" | "deleted" | "modified" | "renamed";
  binary: boolean;
  /** Changes whenever the changed lines of the file do. */
  version: string;
  /** Line counts of both sides; 0 when the file has no changed lines. */
  oldLines: number;
  newLines: number;
  added: LineRange[];
  removed: RemovedRange[];
}

/** The git patch of one changed file with all of its lines. */
export interface FilePatch {
  version: string;
  patch: string;
}

/** Everything a worktree changes since it forked from its base. */
export interface WorktreeDiff {
  worktree: string;
  files: ChangedFile[];
  /** Whether the base already has these changes. */
  isMerged: boolean;
}

/** False for a pure rename, a mode change and a binary file. */
export function hasChangedLines(file: ChangedFile): boolean {
  return file.added.length > 0 || file.removed.length > 0;
}

export function findFile(diff: WorktreeDiff, path: string): ChangedFile | undefined {
  return diff.files.find((file) => file.path === path);
}
