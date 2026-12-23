import { z } from "zod";

const range = z.object({ from: z.number().int(), to: z.number().int() });

/** Removed lines, numbered on the old side; `after` is the new-side line they follow (0 at the top). */
const removedRange = range.extend({ after: z.number().int() });

export const changedFile = z.object({
  path: z.string(),
  oldPath: z.string().nullable(),
  kind: z.enum(["added", "deleted", "modified", "renamed"]),
  binary: z.boolean(),
  /** Line counts of both sides; 0 when the file has no changed lines. */
  oldLines: z.number().int(),
  newLines: z.number().int(),
  added: z.array(range),
  removed: z.array(removedRange),
});

export const worktreeDiff = z.object({
  worktree: z.string(),
  mergeBase: z.string(),
  files: z.array(changedFile),
});

export type Range = z.infer<typeof range>;
export type ChangedFile = z.infer<typeof changedFile>;
export type WorktreeDiff = z.infer<typeof worktreeDiff>;

export function hasChangedLines(file: ChangedFile): boolean {
  return file.added.length > 0 || file.removed.length > 0;
}
