import { findFile, hasChangedLines, type ChangedFile, type WorktreeDiff } from "./diff";
import type { Guide } from "./guide";
import { countLines, selectLines } from "./line-range";
import { listChangedLines, touches, type ChangedLine, type Piece } from "./piece";

/** Changes that no step contains, written as the pieces that would place them. */
export interface Unplaced {
  lines: number;
  pieces: Piece[];
}

/** Distinct changed lines the pieces contain. */
export function countChangedLines(pieces: readonly Piece[], diff: WorktreeDiff): number {
  return [...Map.groupBy(pieces, (piece) => piece.file)]
    .map(([path, own]) => ({ file: findFile(diff, path), own }))
    .reduce((sum, { file, own }) => sum + (file ? collectLines(file, own).size : 0), 0);
}

export function findUnplaced(guide: Guide, diff: Pick<WorktreeDiff, "files">): Unplaced {
  const placed = Map.groupBy(listPieces(guide), (piece) => piece.file);
  const files = diff.files.map((file) => findUnplacedInFile(file, placed.get(file.path) ?? []));
  return { lines: files.reduce((sum, { lines }) => sum + lines, 0), pieces: files.flatMap(({ pieces }) => pieces) };
}

function listPieces(guide: Guide): Piece[] {
  return guide.routes.flatMap((route) => route.steps.flatMap((step) => step.pieces));
}

function findUnplacedInFile(file: ChangedFile, pieces: readonly Piece[]): Unplaced {
  if (!hasChangedLines(file)) return { lines: 0, pieces: pieces.length > 0 ? [] : [{ file: file.path, lines: null }] };
  const placed = collectLines(file, pieces);
  const added = file.added.flatMap((range) => selectLines(range, (line) => !placed.has(`+${line}`)));
  const removed = file.removed.flatMap((range) =>
    selectLines(range, (line) => !placed.has(`-${line}`)).map((part) => ({ ...part, after: range.after })),
  );
  const alone = removed.filter((range) => !added.some((neighbour) => touches(neighbour, range)));
  return {
    lines: countLines([...added, ...removed]),
    pieces: [
      ...added.map(({ from, to }): Piece => ({ file: file.path, lines: { side: "new", from, to } })),
      ...alone.map(({ from, to }): Piece => ({ file: file.path, lines: { side: "old", from, to } })),
    ],
  };
}

function collectLines(file: ChangedFile, pieces: readonly Piece[]): Set<ChangedLine> {
  return new Set(pieces.flatMap((piece) => listChangedLines(file, piece)));
}
