import type {
  Clock,
  DiffReader,
  GuideRepository,
  IdGenerator,
  ReadMarkRepository,
  VersionReader,
} from "../../src/application/ports";
import type { WorktreeDiff } from "../../src/domain/diff";
import { Guide, type DiffSource, type GuideDetails, type GuideState } from "../../src/domain/guide";
import type { FileEdits } from "../../src/domain/line-edits";
import type { FileMarks, SavedMarks } from "../../src/domain/read-lines";
import type { VersionChange } from "../../src/domain/version-edits";
import { NOW } from "../builders";

/** Keeps states, so an unsaved change to a guide stays invisible to the next reader. */
export class InMemoryGuideRepository implements GuideRepository {
  private readonly states = new Map<string, GuideState>();

  find(id: string): Guide | null {
    const state = this.states.get(id);
    return state ? new Guide(structuredClone(state)) : null;
  }

  findLatestInThread(threadId: string): Guide | null {
    const latest = [...this.states.values()].filter((state) => state.threadId === threadId).at(-1);
    return latest ? this.find(latest.id) : null;
  }

  listPublished(threadId: string): GuideDetails[] {
    return [...this.states.values()].filter((state) => state.threadId === threadId && state.publishedAt !== null);
  }

  list(limit: number): GuideDetails[] {
    return [...this.states.values()].slice(0, limit);
  }

  save(guide: Guide): void {
    this.states.set(guide.id, structuredClone(guide.toState()));
  }

  delete(id: string): void {
    this.states.delete(id);
  }
}

/** Marks of one worktree. */
export class InMemoryReadMarks implements ReadMarkRepository {
  constructor(private marks: SavedMarks[]) {}

  list(): SavedMarks[] {
    return this.marks;
  }

  replace(_: unknown, paths: readonly string[], marks: readonly SavedMarks[]): void {
    this.marks = [...this.marks.filter(({ file }) => !paths.includes(file)), ...marks];
  }

  add(_: unknown, marks: readonly FileMarks[]): void {
    for (const { file, version, lines } of marks) {
      const saved = this.marks.find((other) => other.file === file) ?? { file, version, lines: [], edited: [] };
      this.replace(_, [file], [{ ...saved, lines: [...new Set([...saved.lines, ...lines])] }]);
    }
  }

  remove(): void {
    throw new Error("not used");
  }
}

/** Knows the edits it is given, by `from..to`. */
export class FakeVersionReader implements VersionReader {
  constructor(private readonly edits: Record<string, FileEdits> = {}) {}

  async readPatch(): Promise<string> {
    throw new Error("not used");
  }

  async readEdits(_: unknown, changes: readonly VersionChange[]): Promise<(FileEdits | null)[]> {
    return changes.map(({ from, to }) => this.edits[`${from}..${to}`] ?? null);
  }
}

/** Answers with `diff`; `sources` lists what was asked for. */
export class FakeDiffReader implements DiffReader {
  readonly sources: DiffSource[] = [];

  constructor(public diff: WorktreeDiff) {}

  async read({ hostId, worktree, base }: DiffSource): Promise<WorktreeDiff> {
    this.sources.push({ hostId, worktree, base });
    return this.diff;
  }
}

export class FakeClock implements Clock {
  private ticks = 0;

  now(): Date {
    return new Date(NOW.getTime() + this.ticks++ * 1000);
  }
}

export class SequentialIds implements IdGenerator {
  private last = 0;

  next(): string {
    return `g${++this.last}`;
  }
}
