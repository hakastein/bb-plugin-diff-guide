import type { ChangedFile } from "../../domain/diff";
import type { LineRange } from "../../domain/line-range";
import { listChangedLines, type ChangedLine } from "../../domain/piece";

/** The changed block a line belongs to: the removed lines and the added ones that replace them. */
export function listBlockLines(file: ChangedFile, line: ChangedLine): ChangedLine[] {
  const number = Number(line.slice(1));
  const holdsLine = ({ from, to }: LineRange) => number >= from && number <= to;
  const isAdded = line.startsWith("+");
  const picked = isAdded ? undefined : file.removed.find(holdsLine);
  const added = file.added.find((range) => (isAdded ? holdsLine(range) : range.from - 1 === picked?.after));
  const removed = picked ?? file.removed.find((range) => range.after + 1 === added?.from);
  const block = { ...file, added: added ? [added] : [], removed: removed ? [removed] : [] };
  return listChangedLines(block, { file: file.path, lines: null });
}
