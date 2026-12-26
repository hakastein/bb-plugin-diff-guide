import type { WorktreeDiff } from "../domain/diff";
import type { DiffSource, Guide, GuideDetails, WorktreeRef } from "../domain/guide";
import type { FileEdits } from "../domain/line-edits";
import type { ReadMark, ReadMarkKey } from "../domain/read-marks";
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

export interface ReadMarkRepository {
  list(guideId: string): ReadMark[];
  /** Saves `marks` over those of the same route and file; the others stay. */
  save(guideId: string, marks: readonly ReadMark[]): void;
  delete(guideId: string, keys: readonly ReadMarkKey[]): void;
}

/** Tells open tabs that a guide is ready to read. */
export interface PublicationNotifier {
  notifyPublished(guide: Guide): void;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
