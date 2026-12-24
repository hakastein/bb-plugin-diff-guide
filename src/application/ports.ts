import type { ChangedFile, FilePatch, WorktreeDiff } from "../domain/diff";
import type { DiffSource, Guide, GuideDetails, WorktreeRef } from "../domain/guide";
import type { FileMarks } from "../domain/read-lines";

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

export type FileRef = Pick<ChangedFile, "path" | "oldPath">;

export interface FilePatchReader {
  readPatch(source: DiffSource, file: FileRef): Promise<FilePatch>;
}

/** What is read in a worktree, whichever guide led there. Keeps one version of a file. */
export interface ReadMarkRepository {
  list(worktree: WorktreeRef): FileMarks[];
  /** Marks of another version of the same file are dropped. */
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
