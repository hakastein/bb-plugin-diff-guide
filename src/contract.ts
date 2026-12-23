import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { worktreeDiff } from "./diff";

/** Runs on the machine holding the worktree. A relative path resolves against `cwd`. */
export const hostContract = defineRpcContract({
  diff: {
    input: z.strictObject({ cwd: z.string().nullable(), path: z.string(), base: z.string() }),
    output: z.union([z.object({ failure: z.string() }), worktreeDiff]),
    experimental_retryable: true,
  },
});
