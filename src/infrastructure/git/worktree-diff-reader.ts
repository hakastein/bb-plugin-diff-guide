import { resolve } from "node:path";
import type { WorktreeDiff } from "../../domain/diff";
import { openGit, type Git } from "./git";
import { parseFullPatch } from "./patch-parser";
import { withTemporaryIndex } from "./temporary-index";
import { WorktreeError } from "./worktree-error";

const DIFF_FORMAT = [
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--submodule=short",
  "--find-renames",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "--unified=1000000000", // the whole file, so that its lines can be counted
];

/** Reads commits since the fork from `base`, uncommitted edits and untracked files. */
export async function readWorktreeDiff(path: string, base: string, signal?: AbortSignal): Promise<WorktreeDiff> {
  const root = await findRoot(path, signal);
  const git = openGit(root, signal);
  const forkPoint = await findForkPoint(git, root, base, signal);
  const patch = await withTemporaryIndex(
    git,
    root,
    async (index) => (await index`git -c core.quotePath=false diff ${DIFF_FORMAT} ${forkPoint} --`).stdout,
  );
  return { worktree: root, files: parseFullPatch(patch) };
}

async function findRoot(path: string, signal?: AbortSignal): Promise<string> {
  const result = await orReject(
    openGit(path, signal)`git rev-parse --show-toplevel`,
    `${path} is not a git worktree`,
    signal,
  );
  return resolve(result.stdout);
}

async function findForkPoint(git: Git, root: string, base: string, signal?: AbortSignal): Promise<string> {
  await orReject(
    git`git rev-parse --verify --quiet --end-of-options ${`${base}^{commit}`}`,
    `base "${base}" is not a commit in ${root}`,
    signal,
  );
  const result = await orReject(
    git`git merge-base ${base} HEAD`,
    `"${base}" and HEAD of ${root} have no common commit`,
    signal,
  );
  return result.stdout;
}

async function orReject<T>(result: PromiseLike<T>, message: string, signal?: AbortSignal): Promise<T> {
  try {
    return await result;
  } catch (error) {
    signal?.throwIfAborted();
    throw new WorktreeError(message, { cause: error });
  }
}
