import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { readWorktreeDiff } from "./src/infrastructure/git/worktree-diff-reader";
import { WorktreeError } from "./src/infrastructure/git/worktree-error";
import { hostContract } from "./src/infrastructure/host/contract";

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    async readDiff({ worktree, base }, { signal }) {
      try {
        return await readWorktreeDiff(worktree, base, signal);
      } catch (error) {
        if (error instanceof WorktreeError) return { failure: error.message };
        throw error;
      }
    },
  },
});
