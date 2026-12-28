import { parsePatch } from "diff";
import type { ChangedFile } from "../../domain/diff";
import type { Side } from "../../domain/piece";
import { listRows, type FileText, type Row } from "./diff-rows";

export interface FileDiff {
  /** Names the content: the same key has the same text. */
  key: string;
  file: ChangedFile;
  text: FileText;
  rows: readonly Row[];
  /** Sides whose last line has no line break. */
  unterminated: ReadonlySet<Side>;
}

const SIDES: Record<string, readonly Side[]> = { " ": ["old", "new"], "-": ["old"], "+": ["new"] };

export function readFileDiff(file: ChangedFile, patch: string, key: string): FileDiff {
  const [parsed] = parsePatch(patch);
  if (parsed === undefined) throw new Error(`Не удалось разобрать дифф ${file.path}`);
  const text: Record<Side, string[]> = { old: [], new: [] };
  const unterminated = new Set<Side>();
  let sides: readonly Side[] = [];
  for (const line of parsed.hunks.flatMap((hunk) => hunk.lines)) {
    if (line.startsWith("\\")) {
      for (const side of sides) unterminated.add(side);
      continue;
    }
    sides = SIDES[line.charAt(0)] ?? [];
    for (const side of sides) text[side].push(line.slice(1).replace(/\r$/, ""));
  }
  return { key, file, text, rows: listRows(file), unterminated };
}

/** Whether `row` is the last line of a side that has no line break at its end. */
export function isUnterminated({ text, unterminated }: FileDiff, row: Row, side: Side): boolean {
  return unterminated.has(side) && row[side] === text[side].length;
}
