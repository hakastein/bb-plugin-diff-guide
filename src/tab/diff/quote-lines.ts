import { FILE_HEADERS_ONLY, formatPatch, type StructuredPatchHunk } from "diff";
import type { FileDiffMetadata, SelectedLineRange } from "@pierre/diffs";
import type { ChangedFile } from "../../domain/diff";
import { listLines } from "../../domain/line-range";
import { SHOWN_CONTEXT } from "./parse-file-patch";
import { getPatchNames } from "./patch-names";

/** A line of the diff; `old` and `new` are the last lines of both sides up to and including it. */
interface Row {
  sign: "+" | "-" | " ";
  old: number;
  new: number;
}

type FileText = Pick<FileDiffMetadata, "additionLines" | "deletionLines">;

const COLUMN_SIGNS = { unified: "+- ", additions: "+ ", deletions: "- " };

export interface QuotedCode {
  lines: SelectedLineRange;
  column?: keyof typeof COLUMN_SIGNS;
  fragment?: string | null;
}

/**
 * Selected lines of a diff as a git patch in a Markdown code block; null when the file has no such lines.
 */
export function quoteLines(
  file: ChangedFile,
  text: FileText,
  { lines: range, column = "unified", fragment = null }: QuotedCode,
): string | null {
  const rows = listRows(file);
  const ends = [findRow(rows, range.start, range.side), findRow(rows, range.end, range.endSide ?? range.side)] as const;
  if (ends.includes(-1)) return null;
  const hunks = splitByFolds(rows, Math.min(...ends), Math.max(...ends)).map((hunk) =>
    toHunk(
      hunk.filter(({ sign }) => COLUMN_SIGNS[column].includes(sign)),
      text,
    ),
  );
  const patch = formatPatch(
    { ...getPatchNames(file), oldHeader: undefined, newHeader: undefined, hunks },
    FILE_HEADERS_ONLY,
  );
  const fence = findFence(patch, 3);
  const block = `${fence}diff\n${patch}${fence}`;
  return fragment === null ? block : `${block}\nВыделено: ${toInlineCode(fragment)}`;
}

function toInlineCode(code: string): string {
  const fence = findFence(code, 1);
  return fence.length === 1 ? `\`${code}\`` : `${fence} ${code} ${fence}`;
}

/** Backticks that the code does not close. */
function findFence(code: string, length: number): string {
  return "`".repeat(Math.max(length, ...[...code.matchAll(/`+/g)].map(([ticks]) => ticks.length + 1)));
}

/** All lines of a file in the order a unified diff shows them. */
function listRows(file: ChangedFile): Row[] {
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

function findRow(rows: readonly Row[], line: number, side: SelectedLineRange["side"]): number {
  return rows.findIndex((row) =>
    side === "deletions" ? row.sign !== "+" && row.old === line : row.sign !== "-" && row.new === line,
  );
}

/** Leaves out the folded lines between the ends; an end that is far from any change has been unfolded. */
function splitByFolds(rows: readonly Row[], first: number, last: number): Row[][] {
  const isShown = (index: number) =>
    rows.slice(Math.max(0, index - SHOWN_CONTEXT), index + SHOWN_CONTEXT + 1).some(({ sign }) => sign !== " ");
  const parts: { isShown: boolean; rows: Row[] }[] = [];
  for (const [offset, row] of rows.slice(first, last + 1).entries()) {
    const shown = isShown(first + offset);
    const part = parts.at(-1);
    if (part?.isShown === shown) part.rows.push(row);
    else parts.push({ isShown: shown, rows: [row] });
  }
  const hunks: Row[][] = [[]];
  for (const [index, part] of parts.entries()) {
    if (part.isShown || index === 0 || index === parts.length - 1) hunks.at(-1)?.push(...part.rows);
    else hunks.push([]);
  }
  return hunks;
}

function toHunk(rows: readonly Row[], { additionLines, deletionLines }: FileText): StructuredPatchHunk {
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
