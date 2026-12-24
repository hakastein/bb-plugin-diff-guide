import { processFile, trimPatchContext, type FileDiffMetadata } from "@pierre/diffs";

/** Unchanged lines shown around a change; the rest is folded. */
export const SHOWN_CONTEXT = 3;

/** Reads a git patch with all lines of one file; folded lines can be opened. */
export function parseFilePatch(name: string, patch: string, cacheKey: string): FileDiffMetadata {
  const whole = processFile(patch, { isGitDiff: true });
  const diff =
    whole &&
    processFile(trimPatchContext(patch, SHOWN_CONTEXT), {
      isGitDiff: true,
      cacheKey,
      oldFile: { name, contents: whole.deletionLines.join("") },
      newFile: { name, contents: whole.additionLines.join("") },
    });
  if (!diff) throw new Error(`Не удалось разобрать дифф ${name}`);
  return diff;
}
