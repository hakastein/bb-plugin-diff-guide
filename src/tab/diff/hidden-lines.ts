import type { ChangedFile } from "../../domain/diff";
import { listLines } from "../../domain/line-range";
import type { Piece } from "../../domain/piece";

/** Whether pieces show lines that a patch with `context` unchanged lines around each change leaves out. */
export function reachesHiddenLines(file: ChangedFile, pieces: readonly Piece[], context: number): boolean {
  const shown = [
    ...file.added.map(({ from, to }) => ({ from: from - context, to: to + context })),
    ...file.removed.map(({ after }) => ({ from: after + 1 - context, to: after + context })),
  ];
  const isShown = (line: number) => shown.some(({ from, to }) => line >= from && line <= to);
  return pieces.some(({ lines }) => lines?.side === "new" && !listLines(lines).every(isShown));
}
