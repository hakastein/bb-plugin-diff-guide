import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { readFilePatch, readWorktreeDiff } from "./src/infrastructure/git/worktree-diff-reader";
import { WorktreeError } from "./src/infrastructure/git/worktree-error";
import { hostContract } from "./src/infrastructure/host/contract";

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    readDiff: ({ worktree, base }, { signal }) => orFailure(readWorktreeDiff(worktree, base, signal)),
    readPatch: ({ worktree, base, ...file }, { signal }) => orFailure(readFilePatch(worktree, base, file, signal)),
  },
});

async function orFailure<T>(result: Promise<T>): Promise<T | { failure: string }> {
  try {
    return await result;
  } catch (error) {
    if (error instanceof WorktreeError) return { failure: error.message };
    throw error;
  }
}
