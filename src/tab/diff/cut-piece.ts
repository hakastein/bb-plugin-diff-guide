import { processFile, type FileDiffMetadata } from "@pierre/diffs";
import { formatPatch } from "diff";
import type { ChangedFile } from "../../domain/diff";
import type { LineRange } from "../../domain/line-range";
import type { Side } from "../../domain/piece";
import { isRowOf, listRows, toHunk, type FileText } from "./diff-rows";
import { getPatchNames } from "./patch-names";

export function cutPiece(file: ChangedFile, text: FileText, lines: LineRange & { side: Side }): FileDiffMetadata {
  const hunk = toHunk(listRows(file).filter(isRowOf(lines)), text);
  const diff = processFile(
    formatPatch({ ...getPatchNames(file), oldHeader: undefined, newHeader: undefined, hunks: [hunk] }),
  );
  if (!diff) throw new Error(`Не удалось разобрать дифф ${file.path}`);
  return diff;
}
