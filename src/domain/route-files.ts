import { findUnplaced } from "./coverage";
import type { ChangedFile } from "./diff";
import type { Guide } from "./guide";
import { listChangedLines, type ChangedLine, type Piece } from "./piece";

/** Changed lines of one file; none when the file has no changed lines and is read as a whole. */
export interface FileLines {
  file: ChangedFile;
  lines: ChangedLine[];
}

/** Route of the changes that no step contains. */
export const UNPLACED = "";

/** The changed lines a route owns in one file. */
export interface RouteFile extends FileLines {
  route: string;
}

export function selectFileLines(file: ChangedFile, pieces: readonly Piece[]): FileLines {
  return { file, lines: [...new Set(pieces.flatMap((piece) => listChangedLines(file, piece)))] };
}

export function listRouteFiles(guide: Guide, files: readonly ChangedFile[]): RouteFile[] {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const items: RouteFile[] = [];

  for (const route of guide.routes) {
    const pieces = route.steps.flatMap((step) => step.pieces);
    items.push(...groupPieces(route.id, pieces, byPath));
  }

  const unplaced = findUnplaced(guide, { files });
  items.push(...groupPieces(UNPLACED, unplaced.pieces, byPath));

  return items;
}

/** Distinct changed lines of the files. */
export function countDelta(items: readonly FileLines[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const own of Map.groupBy(items, ({ file }) => file.path).values()) {
    for (const line of new Set(own.flatMap(({ lines }) => lines))) {
      if (line.startsWith("+")) added += 1;
      else removed += 1;
    }
  }
  return { added, removed };
}

function groupPieces(route: string, pieces: readonly Piece[], byPath: ReadonlyMap<string, ChangedFile>): RouteFile[] {
  const items: RouteFile[] = [];
  for (const [path, own] of Map.groupBy(pieces, (piece) => piece.file)) {
    const file = byPath.get(path);
    if (file !== undefined) items.push({ route, ...selectFileLines(file, own) });
  }
  return items;
}
