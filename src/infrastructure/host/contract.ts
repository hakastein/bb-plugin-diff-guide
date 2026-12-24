import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { FilePatch, WorktreeDiff } from "../../domain/diff";

const range = z.object({ from: z.number().int(), to: z.number().int() });

const worktreeDiff = z.object({
  worktree: z.string(),
  files: z.array(
    z.object({
      path: z.string(),
      oldPath: z.string().nullable(),
      kind: z.enum(["added", "deleted", "modified", "renamed"]),
      binary: z.boolean(),
      version: z.string(),
      oldLines: z.number().int(),
      newLines: z.number().int(),
      added: z.array(range),
      removed: z.array(range.extend({ after: z.number().int() })),
    }),
  ),
  isMerged: z.boolean(),
}) satisfies z.ZodType<WorktreeDiff>;

const filePatch = z.object({ version: z.string(), patch: z.string() }) satisfies z.ZodType<FilePatch>;

const failure = z.object({ failure: z.string() });

/** What the server asks of the machine that holds a worktree. */
export const hostContract = defineRpcContract({
  readDiff: {
    input: z.strictObject({ worktree: z.string(), base: z.string() }),
    output: z.union([failure, worktreeDiff]),
    experimental_retryable: true,
  },
  readPatch: {
    input: z.strictObject({
      worktree: z.string(),
      base: z.string(),
      path: z.string(),
      oldPath: z.string().nullable(),
    }),
    output: z.union([failure, filePatch]),
    experimental_retryable: true,
  },
});
