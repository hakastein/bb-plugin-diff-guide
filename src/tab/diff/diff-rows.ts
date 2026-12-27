import type { FileDiffMetadata } from "@pierre/diffs";
import type { StructuredPatchHunk } from "diff";
import type { ChangedFile } from "../../domain/diff";
import { listLines, type LineRange } from "../../domain/line-range";
import { touches, type Side } from "../../domain/piece";

/** A line of the diff; `old` and `new` are the last lines of both sides up to and including it. */
export interface Row {
  sign: "+" | "-" | " ";
  old: number;
  new: number;
}

/** `+12` is added line 12, `-9` is removed line 9, ` 12` is unchanged line 12 of the new code. */
export type RowId = `${Row["sign"]}${number}`;

export type FileText = Pick<FileDiffMetadata, "additionLines" | "deletionLines">;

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

export function formatRow({ sign, old, new: line }: Row): RowId {
  return `${sign}${sign === "-" ? old : line}`;
}

export function isRowOf(lines: LineRange & { side: Side }): (row: Row) => boolean {
  return ({ sign, old, new: line }) => {
    if (lines.side === "old") return sign !== "+" && old >= lines.from && old <= lines.to;
    if (sign !== "-") return line >= lines.from && line <= lines.to;
    return touches(lines, { from: old, to: old, after: line });
  };
}

export function toHunk(rows: readonly Row[], { additionLines, deletionLines }: FileText): StructuredPatchHunk {
  const [first = { sign: " ", old: 1, new: 1 }] = rows;
  return {
    oldStart: first.sign === "+" ? first.old + 1 : first.old,
    oldLines: rows.filter(({ sign }) => sign !== "+").length,
    newStart: first.sign === "-" ? first.new + 1 : first.new,
    newLines: rows.filter(({ sign }) => sign !== "-").length,
    lines: rows.map((row) => {
      const text = row.sign === "-" ? deletionLines[row.old - 1] : additionLines[row.new - 1];
      return row.sign + (text ?? "").replace(/\r?\n$/, "");
    }),
  };
}
