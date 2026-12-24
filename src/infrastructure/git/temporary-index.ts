import { copyFile, mkdtemp, rm, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Git } from "./git";
import type { Repository } from "./repository";

/**
 * Runs `use` with a copy of the worktree's index that holds the files as they are now, untracked ones too.
 * The index of the worktree stays as it was.
 */
export async function withTemporaryIndex<T>({ git, root }: Repository, use: (index: Git) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "diff-guide-"));
  try {
    const indexPath = join(directory, "index");
    await copyIndex(resolve(root, (await git`git rev-parse --git-path index`).stdout), indexPath);
    const index = git({ env: { GIT_INDEX_FILE: indexPath } });
    await index`git -c core.safecrlf=false add --update`;
    const untracked = await listUntracked(git);
    if (untracked.length > 0) {
      const input = untracked.join("\0");
      await index({
        input,
      })`git -c core.safecrlf=false --literal-pathspecs add --pathspec-from-file=- --pathspec-file-nul`;
    }
    return await use(index);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Keeps the time of the index: git compares the content of files that are not older than it,
 * and trusts the recorded size and time of the others.
 */
async function copyIndex(from: string, to: string): Promise<void> {
  const { atimeMs, mtimeMs } = await stat(from);
  await copyFile(from, to);
  await utimes(to, Math.floor(atimeMs / 1000), Math.floor(mtimeMs / 1000));
}

async function listUntracked(git: Git): Promise<string[]> {
  const { stdout } = await git`git ls-files --others --exclude-standard -z`;
  const isNestedRepository = (name: string) => name.endsWith("/");
  return stdout.split("\0").filter((name) => name !== "" && !isNestedRepository(name));
}
