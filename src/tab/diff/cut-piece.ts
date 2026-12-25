import { processFile, type FileDiffMetadata } from "@pierre/diffs";
import { formatPatch } from "diff";
import type { ChangedFile } from "../../domain/diff";
import type { LineRange } from "../../domain/line-range";
import { touches, type Side } from "../../domain/piece";
import { listRows, toHunk, type FileText, type Row } from "./diff-rows";
import { getPatchNames } from "./patch-names";

/** A diff of nothing but the given lines, with the removed lines that new ones bring along. */
export function cutPiece(file: ChangedFile, text: FileText, lines: LineRange & { side: Side }): FileDiffMetadata {
  const isOwn = ({ sign, old, new: line }: Row) => {
    if (lines.side === "old") return sign !== "+" && old >= lines.from && old <= lines.to;
    if (sign !== "-") return line >= lines.from && line <= lines.to;
    return touches(lines, { from: old, to: old, after: line });
  };
  const hunk = toHunk(listRows(file).filter(isOwn), text);
  const diff = processFile(
    formatPatch({ ...getPatchNames(file), oldHeader: undefined, newHeader: undefined, hunks: [hunk] }),
  );
  if (!diff) throw new Error(`Не удалось разобрать дифф ${file.path}`);
  return diff;
}
