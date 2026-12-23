import type { WorktreeDiff } from "../domain/diff";
import type { DiffSource, Guide, GuideDetails } from "../domain/guide";

export interface GuideRepository {
  find(id: string): Guide | null;
  findLatestInThread(threadId: string): Guide | null;
  /** The latest updated first. */
  list(limit: number): GuideDetails[];
  save(guide: Guide): void;
  delete(id: string): void;
}

export interface DiffReader {
  /** `source.worktree` may be any path inside the worktree; the diff names its root. */
  read(source: DiffSource, signal?: AbortSignal): Promise<WorktreeDiff>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
