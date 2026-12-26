import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { WorktreeDiff } from "../../domain/diff";
import type { FileEdits } from "../../domain/line-edits";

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

const lineEdits = z.array(
  z.object({
    start: z.number().int(),
    count: z.number().int(),
    newStart: z.number().int(),
    newCount: z.number().int(),
  }),
);
const fileEdits = z.object({ old: lineEdits, new: lineEdits }) satisfies z.ZodType<FileEdits>;

const failure = z.object({ failure: z.string() });

/** What the server asks of the machine that holds a worktree. */
export const hostContract = defineRpcContract({
  readDiff: {
    input: z.strictObject({
      worktree: z.string(),
      base: z.string(),
      moves: z.array(z.strictObject({ from: z.string(), to: z.string() })),
    }),
    output: z.union([failure, worktreeDiff]),
    experimental_retryable: true,
  },
  readPatch: {
    input: z.strictObject({ worktree: z.string(), version: z.string() }),
    output: z.union([failure, z.object({ patch: z.string() })]),
    experimental_retryable: true,
  },
  readEdits: {
    input: z.strictObject({
      worktree: z.string(),
      changes: z.array(z.strictObject({ from: z.string(), to: z.string() })),
    }),
    output: z.union([failure, z.object({ edits: z.array(fileEdits.nullable()) })]),
    experimental_retryable: true,
  },
});
