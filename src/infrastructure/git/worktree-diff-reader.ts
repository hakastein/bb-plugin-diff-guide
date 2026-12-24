import type { FilePatch, WorktreeDiff } from "../../domain/diff";
import { parseFullPatch } from "./patch-parser";
import { Worktree } from "./worktree";
import { WorktreeError } from "./worktree-error";

/** The patch of one file has to fit into one answer of the machine. */
const MAX_PATCH_LENGTH = 4_000_000;

export async function readWorktreeDiff(path: string, base: string, signal?: AbortSignal): Promise<WorktreeDiff> {
  const worktree = await Worktree.open(path, base, signal);
  const files = parseFullPatch(await worktree.readFullPatch());
  const paths = files.flatMap(({ path, oldPath }) => (oldPath === null ? [path] : [oldPath, path]));
  return { worktree: worktree.root, files, isMerged: await worktree.isSquashed(paths) };
}

/** Reads one changed file; a renamed one is found by both of its names. */
export async function readFilePatch(
  root: string,
  base: string,
  { path, oldPath }: { path: string; oldPath: string | null },
  signal?: AbortSignal,
): Promise<FilePatch> {
  const worktree = await Worktree.open(root, base, signal);
  const patch = await worktree.readFullPatch(oldPath === null ? [path] : [path, oldPath]);
  const file = parseFullPatch(patch).find((candidate) => candidate.path === path);
  if (file === undefined) throw new WorktreeError(`${path} is not changed in this diff`);
  if (patch.length > MAX_PATCH_LENGTH) throw new WorktreeError(`${path} is too large to show`);
  return { version: file.version, patch };
}
