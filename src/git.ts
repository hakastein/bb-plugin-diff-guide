import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parsePatch, type StructuredPatch } from "diff";
import type { ChangedFile, WorktreeDiff } from "./diff";

/** A failure the caller can fix: a wrong path or base. */
export class InputError extends Error {}

interface GitOptions {
  signal?: AbortSignal;
  input?: string;
  env?: Record<string, string>;
}

function git(cwd: string, args: string[], { signal, input, env: extra }: GitOptions = {}): Promise<string> {
  return new Promise((done, fail) => {
    const env = { ...process.env, LC_ALL: "C", GIT_OPTIONAL_LOCKS: "0", ...extra };
    const child = execFile("git", args, { cwd, env, signal, maxBuffer: 512 * 1024 * 1024 }, (error, stdout, stderr) =>
      error ? fail(new Error(stderr.trim() || error.message)) : done(stdout),
    );
    child.stdin?.on("error", () => {});
    child.stdin?.end(input ?? "");
  });
}

async function findWorktree(path: string, signal?: AbortSignal): Promise<string> {
  try {
    return resolve((await git(path, ["rev-parse", "--show-toplevel"], { signal })).replace(/\r?\n$/, ""));
  } catch (error) {
    signal?.throwIfAborted();
    throw new InputError(`${path} is not a git worktree`, { cause: error });
  }
}

/** Everything the worktree changes since it forked from `base`: commits, uncommitted edits and untracked files. */
export async function readDiff(path: string, base: string, signal?: AbortSignal): Promise<WorktreeDiff> {
  const worktree = await findWorktree(path, signal);
  const mergeBase = await findMergeBase(worktree, base, signal);
  const patch = await withUntracked(worktree, signal, (index) =>
    git(
      worktree,
      [
        ...["-c", "core.quotePath=false", "diff", "--no-color", "--no-ext-diff", "--no-textconv", "--submodule=short"],
        // Full context makes the hunk header carry the length of the whole file.
        ...["--src-prefix=a/", "--dst-prefix=b/", "--find-renames", "--unified=1000000000", mergeBase, "--"],
      ],
      { signal, env: { GIT_INDEX_FILE: index } },
    ),
  );
  return { worktree, mergeBase, files: parsePatch(patch).filter((file) => file.isGit).map(toChangedFile) };
}

async function findMergeBase(worktree: string, base: string, signal?: AbortSignal): Promise<string> {
  try {
    await git(worktree, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${base}^{commit}`], { signal });
  } catch (error) {
    signal?.throwIfAborted();
    throw new InputError(`base "${base}" is not a commit in ${worktree}`, { cause: error });
  }
  try {
    return (await git(worktree, ["merge-base", base, "HEAD"], { signal })).trim();
  } catch (error) {
    signal?.throwIfAborted();
    throw new InputError(`"${base}" and HEAD of ${worktree} have no common commit`, { cause: error });
  }
}

/** Runs `use` with a temporary copy of the index that also lists untracked files. */
async function withUntracked<T>(
  worktree: string,
  signal: AbortSignal | undefined,
  use: (index: string) => Promise<T>,
): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "diff-guide-"));
  try {
    const index = join(dir, "index");
    const gitPath = async (name: string) =>
      resolve(worktree, (await git(worktree, ["rev-parse", "--git-path", name], { signal })).replace(/\r?\n$/, ""));
    await copyFile(await gitPath("index"), index);
    const listed = await git(worktree, ["ls-files", "--others", "--exclude-standard", "-z"], { signal });
    // A trailing slash marks a nested repository.
    const untracked = listed.split("\0").filter((name) => name !== "" && !name.endsWith("/"));
    if (untracked.length > 0) {
      await git(
        worktree,
        ["--literal-pathspecs", "add", "--intent-to-add", "--pathspec-from-file=-", "--pathspec-file-nul"],
        {
          signal,
          input: untracked.join("\0"),
          // `git add` writes an object; it goes to the temporary directory too.
          env: {
            GIT_INDEX_FILE: index,
            GIT_OBJECT_DIRECTORY: dir,
            GIT_ALTERNATE_OBJECT_DIRECTORIES: await gitPath("objects"),
          },
        },
      );
    }
    return await use(index);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function toChangedFile(patch: StructuredPatch): ChangedFile {
  const oldPath = patch.oldFileName?.replace(/^a\//, "") ?? "";
  const newPath = patch.newFileName?.replace(/^b\//, "") ?? "";
  const file: ChangedFile = {
    path: patch.isDelete ? oldPath : newPath,
    oldPath: patch.isRename ? oldPath : null,
    kind: patch.isCreate ? "added" : patch.isDelete ? "deleted" : patch.isRename ? "renamed" : "modified",
    binary: patch.isBinary ?? false,
    oldLines: 0,
    newLines: 0,
    added: [],
    removed: [],
  };
  for (const hunk of patch.hunks) {
    for (const line of hunk.lines) {
      if (line[0] === "+") {
        const at = ++file.newLines;
        const last = file.added.at(-1);
        if (last?.to === at - 1) last.to = at;
        else file.added.push({ from: at, to: at });
      } else if (line[0] === "-") {
        const at = ++file.oldLines;
        const last = file.removed.at(-1);
        if (last?.to === at - 1 && last.after === file.newLines) last.to = at;
        else file.removed.push({ from: at, to: at, after: file.newLines });
      } else if (line[0] !== "\\") {
        file.oldLines++;
        file.newLines++;
      }
    }
  }
  return file;
}
