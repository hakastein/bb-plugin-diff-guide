import type { ChangedFile, WorktreeDiff } from "../src/domain/diff";
import { Guide } from "../src/domain/guide";
import type { Piece } from "../src/domain/piece";
import { selectFileLines, type RouteFile } from "../src/domain/route-files";

export const NOW = new Date("2026-01-01T10:00:00.000Z");

/** A modified file of 100 lines on both sides unless told otherwise. */
export function changedFile(path: string, changes: Partial<ChangedFile> = {}): ChangedFile {
  return {
    path,
    oldPath: null,
    kind: "modified",
    binary: false,
    version: "1",
    oldLines: 100,
    newLines: 100,
    added: [],
    removed: [],
    ...changes,
  };
}

export function newFile(path: string, lines: number): ChangedFile {
  return changedFile(path, { kind: "added", oldLines: 0, newLines: lines, added: [{ from: 1, to: lines }] });
}

export function diffOf(...files: ChangedFile[]): WorktreeDiff {
  return { worktree: "/repo", files, isMerged: false };
}

type GuideDraft = Parameters<typeof Guide.create>[0];

export function createGuide({ now = NOW, ...draft }: Partial<GuideDraft> & { now?: Date } = {}): Guide {
  return Guide.create(
    { id: "g1", hostId: "host", threadId: "thread", worktree: "/repo", base: "main", title: "Guide", ...draft },
    now,
  );
}

/** Pieces of the version `changedFile` makes. */
export const newLines = (file: string, from: number, to: number) => ({
  file,
  version: "1",
  lines: { side: "new" as const, from, to },
});
export const oldLines = (file: string, from: number, to: number) => ({
  file,
  version: "1",
  lines: { side: "old" as const, from, to },
});
export const wholeFile = (file: string) => ({ file, version: "1", lines: null });

export function routeFile(route: string, file: ChangedFile, ...pieces: Piece[]): RouteFile {
  return { route, ...selectFileLines(file, pieces) };
}
