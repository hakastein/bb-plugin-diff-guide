import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { WorktreeDiff } from "../../domain/diff";

const range = z.object({ from: z.number().int(), to: z.number().int() });

const worktreeDiff = z.object({
  worktree: z.string(),
  files: z.array(
    z.object({
      path: z.string(),
      oldPath: z.string().nullable(),
      kind: z.enum(["added", "deleted", "modified", "renamed"]),
      binary: z.boolean(),
      oldLines: z.number().int(),
      newLines: z.number().int(),
      added: z.array(range),
      removed: z.array(range.extend({ after: z.number().int() })),
    }),
  ),
}) satisfies z.ZodType<WorktreeDiff>;

/** What the server asks of the machine that holds a worktree. */
export const hostContract = defineRpcContract({
  readDiff: {
    input: z.strictObject({ worktree: z.string(), base: z.string() }),
    output: z.union([z.object({ failure: z.string() }), worktreeDiff]),
    experimental_retryable: true,
  },
});
