import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Git } from "./git";

/**
 * Runs `use` with a copy of the worktree's index that also lists untracked files.
 * Everything git writes goes to a temporary directory; the repository stays as it was.
 */
export async function withTemporaryIndex<T>(git: Git, root: string, use: (index: Git) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "diff-guide-"));
  const findGitPath = async (name: string) => resolve(root, (await git`git rev-parse --git-path ${name}`).stdout);
  try {
    const indexPath = join(directory, "index");
    await copyFile(await findGitPath("index"), indexPath);
    const index = git({ env: { GIT_INDEX_FILE: indexPath } });
    const untracked = await listUntracked(git);
    if (untracked.length > 0) {
      await index({
        input: untracked.join("\0"),
        env: { GIT_OBJECT_DIRECTORY: directory, GIT_ALTERNATE_OBJECT_DIRECTORIES: await findGitPath("objects") },
      })`git --literal-pathspecs add --intent-to-add --pathspec-from-file=- --pathspec-file-nul`;
    }
    return await use(index);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function listUntracked(git: Git): Promise<string[]> {
  const { stdout } = await git`git ls-files --others --exclude-standard -z`;
  const isNestedRepository = (name: string) => name.endsWith("/");
  return stdout.split("\0").filter((name) => name !== "" && !isNestedRepository(name));
}
