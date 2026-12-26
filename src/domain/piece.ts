import { hasChangedLines, type ChangedFile, type RemovedRange } from "./diff";
import { moveRange } from "./line-edits";
import { countLines, formatRange, intersect, listLines, type LineRange } from "./line-range";
import type { VersionEdits } from "./version-edits";

export type Side = "new" | "old";

/** The code a step shows: lines of a changed file, or the whole file when `lines` is null. */
export interface Piece {
  file: string;
  lines: (LineRange & { side: Side }) | null;
}

/** A piece of a step; its lines are numbered in one version of the file. */
export interface PlacedPiece extends Piece {
  version: string;
}

/** The same code in the file as it is now; `piece` is null when none of it is left. */
export function movePiece(
  piece: PlacedPiece,
  file: ChangedFile | undefined,
  edits: VersionEdits,
): { piece: PlacedPiece | null; isEdited: boolean } {
  if (piece.version === file?.version) return { piece, isEdited: false };
  const change = file && edits.find({ from: piece.version, to: file.version });
  if (file === undefined || !change) return { piece, isEdited: true };
  const moved = { ...piece, version: file.version };
  if (piece.lines === null) return { piece: moved, isEdited: true };
  const { side } = piece.lines;
  const { range, isEdited } = moveRange(piece.lines, change[side]);
  return { piece: range && { ...moved, lines: { side, ...range } }, isEdited };
}

/** What is wrong with a piece in the current diff; null when it fits. */
export function findPieceProblem({ file: path, lines }: Piece, file: ChangedFile | undefined): string | null {
  if (file === undefined) return `${path} is not changed in this diff`;
  if (lines === null) return null;
  if (!hasChangedLines(file)) return `${path} has no changed lines; place the whole file as ${path}`;
  if (lines.from < 1 || lines.from > lines.to) return `${path}: ${formatRange(lines)} is not a line range`;
  const length = lines.side === "new" ? file.newLines : file.oldLines;
  if (lines.to <= length) return null;
  return `${path}: ${formatRange(lines)} ends after the last line, ${length}, of the ${lines.side} side`;
}

/** A changed line of a file: `+12` is added line 12, `-9` is removed line 9. */
export type ChangedLine = `${"+" | "-"}${number}`;

export function parseChangedLine(line: ChangedLine): [side: Side, number: number] {
  return [line.startsWith("+") ? "new" : "old", Number(line.slice(1))];
}

export function formatChangedLine(side: Side, number: number): ChangedLine {
  return `${side === "new" ? "+" : "-"}${number}`;
}

/**
 * Changed lines a piece contains. New lines bring along the removed lines
 * that the diff shows inside the piece or at its edges.
 */
export function listChangedLines(file: ChangedFile, { lines }: Piece): ChangedLine[] {
  if (lines === null) return [...mark("+", file.added), ...mark("-", file.removed)];
  if (lines.side === "old") return mark("-", clip(file.removed, lines));
  return [
    ...mark("+", clip(file.added, lines)),
    ...mark(
      "-",
      file.removed.filter((range) => touches(lines, range)),
    ),
  ];
}

export function countShownLines(file: ChangedFile, { lines }: Piece & { lines: object }): number {
  const removed = lines.side === "new" ? file.removed.filter((range) => touches(lines, range)) : [];
  return countLines([lines, ...removed]);
}

/** Whether the diff shows removed lines inside or next to a range of new lines. */
export function touches({ from, to }: LineRange, { after }: RemovedRange): boolean {
  return after >= from - 1 && after <= to;
}

function mark(sign: "+" | "-", ranges: readonly LineRange[]): ChangedLine[] {
  return ranges.flatMap((range) => listLines(range).map((line): ChangedLine => `${sign}${line}`));
}

function clip(ranges: readonly LineRange[], bounds: LineRange): LineRange[] {
  return ranges.flatMap((range) => intersect(range, bounds) ?? []);
}
