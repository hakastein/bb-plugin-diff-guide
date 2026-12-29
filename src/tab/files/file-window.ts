import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import { listChangedRows, toDiffItems } from "../diff/diff-items";
import { listRows } from "../diff/diff-rows";
import type { DiffStyle } from "../state/use-diff-style";

export interface FileSectionBounds {
  path: string;
  /** Distance from the scroller's top edge to the section's top edge, in px. */
  top: number;
  /** Distance from the scroller's top edge to the section's bottom edge, in px. */
  bottom: number;
}

export interface ReservedHeight {
  version: string;
  height: number;
}

/** Ignore subpixel remnants of a scrolled-past section still touching the top edge. */
const ACTIVE_EDGE_TOLERANCE = 1;
const MOUNT_MARGIN = 1200;
const UNMOUNT_MARGIN = 2400;
const LINE_HEIGHT = 22;
const FOLD_HEIGHT = 38;
const NOTE_ROW_HEIGHT = 34;

export function fileKey({ path, version }: Pick<ChangedFile, "path" | "version">): string {
  return `${path}\0${version}`;
}

export function resolveFilePath(files: readonly { file: { path: string } }[], path: string | null): string | null {
  if (path !== null && files.some(({ file }) => file.path === path)) return path;
  return files[0]?.file.path ?? null;
}

export function findActiveFile(sections: readonly FileSectionBounds[]): string | null {
  if (sections.length === 0) return null;
  return (sections.find(({ bottom }) => bottom > ACTIVE_EDGE_TOLERANCE) ?? sections.at(-1)!).path;
}

export function selectMountedFiles(
  sections: readonly FileSectionBounds[],
  viewportHeight: number,
  mounted: ReadonlySet<string>,
  pinnedPath: string | null = null,
): ReadonlySet<string> {
  const next = new Set<string>();
  for (const { path, top, bottom } of sections) {
    const isPinned = pinnedPath !== null && path === pinnedPath;
    const isNear = bottom >= -MOUNT_MARGIN && top <= viewportHeight + MOUNT_MARGIN;
    const isKept = mounted.has(path) && bottom >= -UNMOUNT_MARGIN && top <= viewportHeight + UNMOUNT_MARGIN;
    if (isPinned || isNear || isKept) next.add(path);
  }
  if (next.size === mounted.size && [...next].every((path) => mounted.has(path))) return mounted;
  return next;
}

export function estimateDiffHeight(
  file: ChangedFile,
  layout: DiffStyle,
  placedNoteRows = 0,
  openedRows?: ReadonlySet<number>,
): number {
  if (!hasChangedLines(file)) return 0;
  const rows = listRows(file);
  const changed = listChangedRows(rows);
  const shown = openedRows && openedRows.size > 0 ? changed.union(openedRows) : changed;
  const items = toDiffItems(rows, shown);
  const isPaired = layout === "split" && file.kind !== "added" && file.kind !== "deleted";
  let lines = 0;
  let folds = 0;
  for (const item of items) {
    if ("fold" in item) {
      folds += 1;
      continue;
    }
    if (!isPaired) {
      lines += item.rows.to - item.rows.from + 1;
      continue;
    }
    let removed = 0;
    let added = 0;
    for (let index = item.rows.from; index <= item.rows.to; index++) {
      const { sign } = rows[index]!;
      if (sign === "-") removed += 1;
      else if (sign === "+") added += 1;
      else {
        lines += Math.max(removed, added) + 1;
        removed = 0;
        added = 0;
      }
    }
    lines += Math.max(removed, added);
  }
  return lines * LINE_HEIGHT + folds * FOLD_HEIGHT + placedNoteRows * NOTE_ROW_HEIGHT;
}

export function resolveReservedHeight(input: {
  version: string;
  isCollapsed: boolean;
  needsDiff: boolean;
  isMounted: boolean;
  measuredHeight: number | undefined;
  previous: ReservedHeight | null;
  estimate: () => number;
}): ReservedHeight | null {
  const { version, isCollapsed, needsDiff, isMounted, measuredHeight, previous, estimate } = input;
  if (isCollapsed || !needsDiff) return null;
  if (measuredHeight !== undefined) return { version, height: measuredHeight };
  // Keep an offscreen file's placeholder height fixed across wrap and column toggles so only mounted viewers reflow.
  if (!isMounted && previous?.version === version) return previous;
  return { version, height: estimate() };
}
