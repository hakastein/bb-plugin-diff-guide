import type { WorktreeDiff } from "../../domain/diff";
import { parseFullPatch } from "./patch-parser";
import { openRepository } from "./repository";
import { withTemporaryIndex } from "./temporary-index";
import { Worktree } from "./worktree";

/** `objects` is the directory that keeps the content of uncommitted edits. */
export async function readWorktreeDiff(
  path: string,
  base: string,
  objects: string,
  signal?: AbortSignal,
): Promise<WorktreeDiff> {
  const repository = await openRepository(path, objects, signal);
  return withTemporaryIndex(repository, async (index) => {
    const worktree = await Worktree.open(repository, index, base, signal);
    const { patch, versions } = await worktree.readFullPatch();
    const files = parseFullPatch(patch).map((file) => ({ ...file, version: versions.get(file.path) ?? "" }));
    const paths = files.flatMap(({ path, oldPath }) => (oldPath === null ? [path] : [oldPath, path]));
    return { worktree: repository.root, files, isMerged: await worktree.isSquashed(paths) };
  });
}
