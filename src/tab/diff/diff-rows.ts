import type { StructuredPatchHunk } from "diff";
import type { ChangedFile } from "../../domain/diff";
import { listLines } from "../../domain/line-range";
import { formatChangedLine, type ChangedLine, type Side } from "../../domain/piece";

/** A line of the diff; `old` and `new` are the last lines of both sides up to and including it. */
export interface Row {
  sign: "+" | "-" | " ";
  old: number;
  new: number;
}

export type FileText = Record<Side, readonly string[]>;

/** All lines of a file in the order a unified diff shows them. */
export function listRows(file: ChangedFile): Row[] {
  const added = new Set(file.added.flatMap(listLines));
  const removed = new Map(file.removed.map((range) => [range.after, listLines(range)]));
  const rows: Row[] = [];
  let old = 0;
  for (let line = 0; line <= file.newLines; line++) {
    if (added.has(line)) rows.push({ sign: "+", old, new: line });
    else if (line > 0) rows.push({ sign: " ", old: ++old, new: line });
    for (old of removed.get(line) ?? []) rows.push({ sign: "-", old, new: line });
  }
  return rows;
}

export function getSide({ sign }: Row): Side {
  return sign === "-" ? "old" : "new";
}

export function readRow(text: FileText, row: Row, side = getSide(row)): string {
  return text[side][row[side] - 1] ?? "";
}

export function getChangedLine(row: Row): ChangedLine | null {
  return row.sign === " " ? null : formatChangedLine(getSide(row), row[getSide(row)]);
}

export function toHunk(rows: readonly Row[], text: FileText): StructuredPatchHunk {
  const [first = { sign: " ", old: 1, new: 1 }] = rows;
  return {
    oldStart: first.sign === "+" ? first.old + 1 : first.old,
    oldLines: rows.filter(({ sign }) => sign !== "+").length,
    newStart: first.sign === "-" ? first.new + 1 : first.new,
    newLines: rows.filter(({ sign }) => sign !== "-").length,
    lines: rows.map((row) => row.sign + readRow(text, row)),
  };
}
