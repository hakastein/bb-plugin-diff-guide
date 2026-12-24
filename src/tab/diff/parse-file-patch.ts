import { processFile, trimPatchContext, type FileDiffMetadata } from "@pierre/diffs";
import { formatPatch, parsePatch } from "diff";
import type { ChangedFile } from "../../domain/diff";
import { getPatchNames } from "./patch-names";

/** Unchanged lines shown around a change; the rest is folded. */
export const SHOWN_CONTEXT = 3;

/** Reads a git patch with all lines of a file; folded lines can be opened. */
export function parseFilePatch(file: ChangedFile, patch: string, cacheKey: string): FileDiffMetadata {
  const { path: name, kind } = file;
  const [parsed] = parsePatch(patch);
  const named =
    parsed &&
    formatPatch({
      ...parsed,
      ...getPatchNames(file),
      isCreate: kind === "added",
      isDelete: kind === "deleted",
      isRename: kind === "renamed",
    });
  const whole = named && processFile(named, { isGitDiff: true });
  const diff =
    whole &&
    processFile(trimPatchContext(named, SHOWN_CONTEXT), {
      isGitDiff: true,
      cacheKey,
      oldFile: { name, contents: whole.deletionLines.join("") },
      newFile: { name, contents: whole.additionLines.join("") },
    });
  if (!diff) throw new Error(`Не удалось разобрать дифф ${name}`);
  return diff;
}
