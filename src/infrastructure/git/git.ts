import { execa } from "execa";

/** Room for the patch of a whole worktree with every changed file in full. */
const MAX_OUTPUT = 512 * 1024 * 1024;

export type Git = ReturnType<typeof openGit>;

/** Commands of one directory: await git`git status`. */
export function openGit(directory: string, cancelSignal?: AbortSignal) {
  return execa({
    cwd: directory,
    env: { LC_ALL: "C", GIT_OPTIONAL_LOCKS: "0" },
    maxBuffer: MAX_OUTPUT,
    ...(cancelSignal && { cancelSignal }),
  });
}
