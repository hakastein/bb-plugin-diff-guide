import type { ChangedFile, FilePatch } from "../domain/diff";
import type { DiffSource, GuideDetails, GuideState } from "../domain/guide";
import { ReadLines, selectCurrentMarks, selectFileLines, type FileMarks } from "../domain/read-lines";
import { getGuide } from "./get-guide";
import type { GuideDiffs } from "./guide-diffs";
import type { FilePatchReader, FileRef, GuideRepository, ReadMarkRepository } from "./ports";

/** A guide next to the diff as it is now. */
export interface OpenGuide {
  guide: GuideState;
  files: ChangedFile[];
  read: FileMarks[];
}

/** How much of the current diff is read, or why the diff cannot be read. */
export type Progress = { read: number; total: number; isRead: boolean; isMerged: boolean } | { problem: string };

export interface GuideProgress {
  guide: GuideDetails;
  progress: Progress;
}

/** Whether a guide has nothing left for its reader: it is read, merged, or its worktree is gone. */
export function isFinished(progress: Progress): boolean {
  return "problem" in progress || progress.isRead || progress.isMerged;
}

export class GuideReader {
  constructor(
    private readonly guides: GuideRepository,
    private readonly diffs: GuideDiffs,
    private readonly patches: FilePatchReader,
    private readonly marks: ReadMarkRepository,
  ) {}

  /** Published guides of a thread, the latest first. */
  listInThread(threadId: string): Promise<GuideProgress[]> {
    return this.addProgress(this.guides.listPublished(threadId));
  }

  /** Guides of all threads, the latest updated first. */
  listLatest(limit: number, signal?: AbortSignal): Promise<GuideProgress[]> {
    return this.addProgress(this.guides.list(limit), signal);
  }

  async open(id: string): Promise<OpenGuide> {
    const { files } = await this.diffs.refresh(getGuide(this.guides, id));
    const guide = getGuide(this.guides, id);
    return { guide: guide.toState(), files, read: selectCurrentMarks(this.marks.list(guide.source), files) };
  }

  readPatch(id: string, file: FileRef): Promise<FilePatch> {
    return this.patches.readPatch(getGuide(this.guides, id).source, file);
  }

  mark(id: string, marks: readonly FileMarks[], isRead: boolean): void {
    const { source } = getGuide(this.guides, id);
    if (isRead) this.marks.add(source, marks);
    else this.marks.remove(source, marks);
  }

  private addProgress(guides: GuideDetails[], signal?: AbortSignal): Promise<GuideProgress[]> {
    return Promise.all(guides.map(async (guide) => ({ guide, progress: await this.readProgress(guide, signal) })));
  }

  private async readProgress(source: DiffSource, signal?: AbortSignal): Promise<Progress> {
    try {
      const { files, isMerged } = await this.diffs.read(source, signal);
      const lines = files.map((file) => selectFileLines(file, [{ file: file.path, lines: null }]));
      const read = ReadLines.fromMarks(selectCurrentMarks(this.marks.list(source), files));
      return { ...read.count(lines), isRead: read.hasAll(lines), isMerged };
    } catch (error) {
      if (signal?.aborted) throw error;
      return { problem: error instanceof Error ? error.message : String(error) };
    }
  }
}
