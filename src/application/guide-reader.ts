import type { ChangedFile } from "../domain/diff";
import type { GuideDetails, GuideState, StepRef } from "../domain/guide";
import { GuideError } from "../domain/guide-error";
import { ReadMarks, type ReadMark, type ReadMarkKey } from "../domain/read-marks";
import { countDelta, selectFileLines, type RouteFile } from "../domain/route-files";
import type { CodeReader } from "./code-reader";
import { readCurrentGuide } from "./current-guide";
import { getGuide } from "./get-guide";
import type { GuideRepository, ReadMarkRepository, VersionReader } from "./ports";

/** A guide laid over the code as it is now. */
export interface OpenGuide {
  guide: GuideState;
  files: ChangedFile[];
  marks: ReadMark[];
}

export type SeenFile = Omit<ReadMark, "isEdited">;

/** What tells one state of a guide and its code from another. */
export interface GuideVersion {
  publishedAt: string | null;
  files: Pick<ChangedFile, "path" | "version">[];
}

/** A guide for its author: steps whose code was edited since they were written, or why the code cannot be read. */
export type GuideCheck = { guide: GuideState } & (
  { edited: StepRef[]; files: RouteFile[]; marks: ReadMark[] } | { problem: string }
);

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
    const { guide, diff, savedMarks, marks } = await readCurrentGuide(this.guides, this.code, this.marks, id);
    this.syncMarks(id, savedMarks, marks);
    return { guide: guide.toState(), files: diff.files, marks };
  }

  async readVersion(id: string): Promise<GuideVersion> {
    const guide = getGuide(this.guides, id);
    const { diff } = await this.code.read(guide.source, []);
    return { publishedAt: guide.publishedAt, files: diff.files.map(({ path, version }) => ({ path, version })) };
  }

  /** The guide as its author left it, moved to the code as it is now when there is any. */
  async check(id: string, signal?: AbortSignal): Promise<GuideCheck> {
    const initial = getGuide(this.guides, id);
    try {
      const { guide, edited, files, marks } = await readCurrentGuide(this.guides, this.code, this.marks, id, signal);
      return { guide: guide.toState(), edited, files, marks };
    } catch (error) {
      return { guide: initial.toState(), problem: describeFailure(error, signal) };
    }
  }

  readPatch(id: string, version: string): Promise<string> {
    return this.versions.readPatch(getGuide(this.guides, id).source, version);
  }

  /** Ticks or unticks all the files or none: refused when a saved mark of a file has another version than the screen. */
  setRead(id: string, items: readonly SeenFile[], isRead: boolean): void {
    getGuide(this.guides, id);
    const saved = this.marks.list(id);
    for (const item of items) {
      if (saved.some((mark) => mark.file === item.file && mark.version !== item.version)) {
        throw new GuideError("outdated", `${item.file} has changed since the guide was opened`);
      }
    }
    if (isRead) {
      this.marks.save(
        id,
        items.map((item) => ({ ...item, isEdited: false })),
      );
    } else {
      this.marks.delete(
        id,
        items.map(({ route, file }) => ({ route, file })),
      );
    }
  }

  private syncMarks(id: string, saved: readonly ReadMark[], current: readonly ReadMark[]): void {
    const byKey = new Map(saved.map((mark) => [markKey(mark), mark]));
    const currentKeys = new Set(current.map(markKey));
    const dropped: ReadMarkKey[] = saved
      .filter((mark) => !currentKeys.has(markKey(mark)))
      .map(({ route, file }) => ({ route, file }));
    const changed = current.filter((mark) => !sameMark(byKey.get(markKey(mark)), mark));
    if (dropped.length > 0) this.marks.delete(id, dropped);
    if (changed.length > 0) this.marks.save(id, changed);
  }

  private addProgress(guides: GuideDetails[], signal?: AbortSignal): Promise<GuideProgress[]> {
    return Promise.all(guides.map(async (guide) => ({ guide, progress: await this.readProgress(guide, signal) })));
  }

  private async readProgress(details: GuideDetails, signal?: AbortSignal): Promise<Progress> {
    try {
      const { guide, diff, files, marks } = await readCurrentGuide(
        this.guides,
        this.code,
        this.marks,
        details.id,
        signal,
      );
      const { read, total } = ReadMarks.from(marks).count(files);
      const { added, removed } = countDelta(
        diff.files.map((file) => selectFileLines(file, [{ file: file.path, lines: null }])),
      );
      return { read, total, changedLines: added + removed, blocks: guide.blocks.length, isMerged: diff.isMerged };
    } catch (error) {
      return { problem: describeFailure(error, signal) };
    }
  }
}

function markKey({ route, file }: ReadMarkKey): string {
  return `${route}\0${file}`;
}

function sameMark(a: ReadMark | undefined, b: ReadMark): boolean {
  return (
    a !== undefined &&
    a.version === b.version &&
    a.isEdited === b.isEdited &&
    a.lines.length === b.lines.length &&
    a.lines.every((line, index) => line === b.lines[index])
  );
}

function describeFailure(error: unknown, signal: AbortSignal | undefined): string {
  if (signal?.aborted) throw error;
  return error instanceof Error ? error.message : String(error);
}
