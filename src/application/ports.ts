import type { WorktreeDiff } from "../domain/diff";
import type { DiffSource, Guide, GuideDetails, WorktreeRef } from "../domain/guide";
import type { FileEdits } from "../domain/line-edits";
import type { FileMarks, SavedMarks } from "../domain/read-lines";
import type { VersionChange } from "../domain/version-edits";

export interface GuideRepository {
  find(id: string): Guide | null;
  findLatestInThread(threadId: string): Guide | null;
  /** Published guides of a thread, the latest first. */
  listPublished(threadId: string): GuideDetails[];
  /** The latest updated first. */
  list(limit: number): GuideDetails[];
  save(guide: Guide): void;
  delete(id: string): void;
}

export interface DiffReader {
  /** `source.worktree` may be any path inside the worktree; the diff names its root. */
  read(source: DiffSource, signal?: AbortSignal): Promise<WorktreeDiff>;
}

/** Reads versions of changed files, earlier ones too. */
export interface VersionReader {
  /** The git patch with all lines of the file. */
  readPatch(worktree: WorktreeRef, version: string): Promise<string>;
  /** Answers in the order of `changes`; null when the content of a version is no longer stored. */
  readEdits(
    worktree: WorktreeRef,
    changes: readonly VersionChange[],
    signal?: AbortSignal,
  ): Promise<(FileEdits | null)[]>;
}

/** What is read in a worktree, whichever guide led there. Keeps one version of a file. */
export interface ReadMarkRepository {
  list(worktree: WorktreeRef): SavedMarks[];
  /** Drops the marks of the files in `paths` and saves `marks`. */
  replace(worktree: WorktreeRef, paths: readonly string[], marks: readonly SavedMarks[]): void;
  /** The files have no marks yet or marks of the same version. */
  add(worktree: WorktreeRef, marks: readonly FileMarks[]): void;
  remove(worktree: WorktreeRef, marks: readonly FileMarks[]): void;
}

/** Tells open tabs that a guide is ready to read. */
export interface PublicationNotifier {
  notifyPublished(guide: Guide): void;
}

/** Where the reader sees guides. */
export interface ReaderPanel {
  /** False when no bb window is open to show it. */
  open(threadId: string, guideId: string): Promise<boolean>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
