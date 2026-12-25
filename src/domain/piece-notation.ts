import { findFile, type WorktreeDiff } from "./diff";
import { GuideError } from "./guide-error";
import { formatRange } from "./line-range";
import { findPieceProblem, type Piece, type PlacedPiece } from "./piece";

const WITH_LINES = /^(?<file>.+?):(?<old>old:)?(?<ranges>\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)$/;

/**
 * Reads `src/a.ts` as a whole file, `src/a.ts:10-42,50` as new lines and
 * `src/a.ts:old:8-9` as removed ones. Reports the problems of all pieces at once.
 */
export function parsePieces(texts: readonly string[], diff: WorktreeDiff): PlacedPiece[] {
  const pieces = texts.flatMap((text) => readPieces(text, diff));
  const problems = pieces.flatMap((piece) => findPieceProblem(piece, findFile(diff, piece.file)) ?? []);
  if (problems.length > 0) throw new GuideError("invalid_piece", [...new Set(problems)].join("\n"));
  return pieces.map((piece) => ({ ...piece, version: findFile(diff, piece.file)?.version ?? "" }));
}

export function parsePiece(text: string, diff: WorktreeDiff): PlacedPiece {
  const [piece, ...others] = parsePieces([text], diff);
  if (piece === undefined || others.length > 0) throw new GuideError("invalid_piece", `${text} is more than one range`);
  return piece;
}

function readPieces(text: string, diff: WorktreeDiff): Piece[] {
  const groups = findFile(diff, text) ? undefined : WITH_LINES.exec(text)?.groups;
  if (groups === undefined) return [{ file: text, lines: null }];
  return groups.ranges!.split(",").map((range) => {
    const [from, to = from] = range.split("-").map(Number) as [number, number?];
    return { file: groups.file!, lines: { side: groups.old ? "old" : "new", from, to } };
  });
}

/** Writes pieces the way `parsePieces` reads them, neighbours of one file and side together. */
export function formatPieces(pieces: readonly Piece[]): string[] {
  const groups: { prefix: string; ranges: string[] }[] = [];
  for (const { file, lines } of pieces) {
    if (lines === null) {
      groups.push({ prefix: file, ranges: [] });
      continue;
    }
    const prefix = `${file}:${lines.side === "old" ? "old:" : ""}`;
    const last = groups.at(-1);
    if (last?.prefix === prefix) last.ranges.push(formatRange(lines));
    else groups.push({ prefix, ranges: [formatRange(lines)] });
  }
  return groups.map(({ prefix, ranges }) => prefix + ranges.join(","));
}
