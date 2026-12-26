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
import type { ReadMark, ReadMarkKey } from "../../src/domain/read-marks";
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

export class InMemoryReadMarks implements ReadMarkRepository {
  private readonly guides = new Map<string, Map<string, ReadMark>>();

  list(guideId: string): ReadMark[] {
    return structuredClone([...this.ofGuide(guideId).values()]);
  }

  save(guideId: string, marks: readonly ReadMark[]): void {
    for (const { route, file, version, lines, isEdited } of marks)
      this.ofGuide(guideId).set(`${route} ${file}`, { route, file, version, lines: [...lines], isEdited });
  }

  delete(guideId: string, keys: readonly ReadMarkKey[]): void {
    for (const { route, file } of keys) this.ofGuide(guideId).delete(`${route} ${file}`);
  }

  private ofGuide(guideId: string): Map<string, ReadMark> {
    const marks = this.guides.get(guideId) ?? new Map<string, ReadMark>();
    this.guides.set(guideId, marks);
    return marks;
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

  async read({ hostId, worktree, base, moves }: DiffSource): Promise<WorktreeDiff> {
    this.sources.push({ hostId, worktree, base, moves });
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
