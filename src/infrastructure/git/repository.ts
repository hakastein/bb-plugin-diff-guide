import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { openGit, type Git } from "./git";
import { WorktreeError } from "./worktree-error";

/** Git of one worktree. It reads the objects of the repository and writes new ones to a directory outside of it. */
export interface Repository {
  root: string;
  git: Git;
}

export async function openRepository(path: string, objects: string, signal?: AbortSignal): Promise<Repository> {
  const result = await orReject(
    openGit(path, signal)`git rev-parse --show-toplevel`,
    `${path} is not a git worktree`,
    signal,
  );
  const root = resolve(result.stdout);
  const git = openGit(root, signal);
  const { stdout: ownObjects } = await git`git rev-parse --path-format=absolute --git-path objects`;
  await mkdir(objects, { recursive: true });
  const env = { GIT_OBJECT_DIRECTORY: objects, GIT_ALTERNATE_OBJECT_DIRECTORIES: ownObjects };
  return { root, git: git({ env }) };
}

export async function orReject<T>(result: PromiseLike<T>, message: string, signal?: AbortSignal): Promise<T> {
  try {
    return await result;
  } catch (error) {
    signal?.throwIfAborted();
    throw new WorktreeError(message, { cause: error });
  }
}
