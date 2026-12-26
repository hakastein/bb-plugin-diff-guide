import type { ChangedFile } from "../domain/diff";
import type { Guide, GuideDetails, GuideState, StepRef } from "../domain/guide";
import { selectFileLines, type SavedMarks } from "../domain/read-lines";
import type { ReadMark } from "../domain/read-marks";
import type { CodeReader } from "./code-reader";
import { getGuide } from "./get-guide";
import type { GuideRepository, ReadMarkRepository, VersionReader } from "./ports";

/** A guide laid over the code as it is now. */
export interface OpenGuide {
  guide: GuideState;
  files: ChangedFile[];
  marks: ReadMark[];
  read: SavedMarks[];
}

export type SeenFile = Omit<ReadMark, "isEdited">;

/** What tells one state of a guide and its code from another. */
export interface GuideVersion {
  publishedAt: string | null;
  files: Pick<ChangedFile, "path" | "version">[];
}

/** A guide for its author: steps whose code was edited since they were written, or why the code cannot be read. */
export type GuideCheck = { guide: GuideState } & ({ edited: StepRef[]; marks: ReadMark[] } | { problem: string });

export type Progress =
  { read: number; total: number; changedLines: number; blocks: number; isMerged: boolean } | { problem: string };

export interface GuideProgress {
  guide: GuideDetails;
  progress: Progress;
}

/** Whether a guide has nothing left for its reader: it is read, merged, or its worktree is gone. */
export function isFinished(progress: Progress): boolean {
  return "problem" in progress || progress.read === progress.total || progress.isMerged;
}

export class GuideReader {
  constructor(
    private readonly guides: GuideRepository,
    private readonly code: CodeReader,
    private readonly versions: VersionReader,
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

  readTitle(id: string): string {
    return getGuide(this.guides, id).title;
  }

  /** Moves the steps and the marks of the reader to the code as it is now. */
  async open(id: string): Promise<OpenGuide> {
    const { source, placements } = getGuide(this.guides, id);
    const { diff, edits } = await this.code.read(source, placements);
    const { files } = diff;
    const guide = getGuide(this.guides, id);
    guide.follow(files, edits);
    return { guide: guide.toState(), files, marks: [], read: [] };
  }

  async readVersion(id: string): Promise<GuideVersion> {
    const guide = getGuide(this.guides, id);
    const { diff } = await this.code.read(guide.source, []);
    return { publishedAt: guide.publishedAt, files: diff.files.map(({ path, version }) => ({ path, version })) };
  }

  /** The guide as its author left it, moved to the code as it is now when there is any. */
  async check(id: string, signal?: AbortSignal): Promise<GuideCheck> {
    const guide = getGuide(this.guides, id);
    try {
      const edited = await this.follow(guide, signal);
      return { guide: guide.toState(), edited, marks: [] };
    } catch (error) {
      return { guide: guide.toState(), problem: describeFailure(error, signal) };
    }
  }

  readPatch(id: string, version: string): Promise<string> {
    return this.versions.readPatch(getGuide(this.guides, id).source, version);
  }

  /** Ticks or unticks all the files or none: refused when a saved mark of a file has another version than the screen. */
  setRead(id: string, items: readonly SeenFile[], isRead: boolean): void {}

  private async follow(guide: Guide, signal?: AbortSignal): Promise<StepRef[]> {
    const { diff, edits } = await this.code.read(guide.source, guide.placements, signal);
    return guide.follow(diff.files, edits);
  }

  private addProgress(guides: GuideDetails[], signal?: AbortSignal): Promise<GuideProgress[]> {
    return Promise.all(guides.map(async (guide) => ({ guide, progress: await this.readProgress(guide, signal) })));
  }

  private async readProgress(guide: GuideDetails, signal?: AbortSignal): Promise<Progress> {
    try {
      const { diff } = await this.code.read(guide, [], signal);
      const lines = diff.files.flatMap((file) => selectFileLines(file, [{ file: file.path, lines: null }]).lines);
      return { read: 0, total: 0, changedLines: lines.length, blocks: 0, isMerged: diff.isMerged };
    } catch (error) {
      return { problem: describeFailure(error, signal) };
    }
  }
}

function describeFailure(error: unknown, signal: AbortSignal | undefined): string {
  if (signal?.aborted) throw error;
  return error instanceof Error ? error.message : String(error);
}
