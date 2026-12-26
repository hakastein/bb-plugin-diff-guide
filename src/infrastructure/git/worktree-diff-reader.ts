import type { ChangedFile, FileMove, WorktreeDiff } from "../../domain/diff";
import { joinVersions, readVersionPatch } from "./file-version";
import { parseFullPatch, readPatchLines } from "./patch-parser";
import { openRepository, type Repository } from "./repository";
import { withTemporaryIndex } from "./temporary-index";
import { Worktree } from "./worktree";

interface DiffRequest {
  path: string;
  base: string;
  moves?: readonly FileMove[];
}

/** `objects` is the directory that keeps the content of uncommitted edits. */
export async function readWorktreeDiff(
  { path, base, moves = [] }: DiffRequest,
  objects: string,
  signal?: AbortSignal,
): Promise<WorktreeDiff> {
  const repository = await openRepository(path, objects, signal);
  return withTemporaryIndex(repository, async (index) => {
    const worktree = await Worktree.open(repository, index, base, signal);
    const { patch, versions } = await worktree.readFullPatch();
    const found = parseFullPatch(patch).map((file) => ({ ...file, version: versions.get(file.path) ?? "" }));
    const paths = found.flatMap(({ path, oldPath }) => (oldPath === null ? [path] : [oldPath, path]));
    const files = await joinMoves(repository, found, moves, signal);
    return { worktree: repository.root, files, isMerged: await worktree.isSquashed(paths) };
  });
}

/** Shows a deleted and a new file as one renamed file; a move that the diff no longer holds is left out. */
async function joinMoves(
  repository: Repository,
  files: readonly ChangedFile[],
  moves: readonly FileMove[],
  signal?: AbortSignal,
): Promise<ChangedFile[]> {
  let joined = [...files];
  for (const move of moves) {
    const from = joined.find(({ path, kind }) => path === move.from && kind === "deleted");
    const to = joined.find(({ path, kind }) => path === move.to && kind === "added");
    if (from === undefined || to === undefined || from.binary || to.binary) continue;
    const version = joinVersions(from.version, to.version);
    const { patch } = await readVersionPatch(repository, version, signal);
    const renamed = { ...to, ...readPatchLines(patch), kind: "renamed" as const, oldPath: from.path, version };
    joined = joined.filter((file) => file !== from).map((file) => (file === to ? renamed : file));
  }
  return joined;
}
