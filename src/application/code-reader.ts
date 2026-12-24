import type { WorktreeDiff } from "../domain/diff";
import type { DiffSource } from "../domain/guide";
import { listVersionChanges, VersionEdits, type Versioned } from "../domain/version-edits";
import type { DiffReader, VersionReader } from "./ports";

/** The code of a worktree as it is now, and what was edited in its files since earlier versions. */
export interface CurrentCode {
  diff: WorktreeDiff;
  edits: VersionEdits;
}

export class CodeReader {
  constructor(
    private readonly diffs: DiffReader,
    private readonly versions: VersionReader,
  ) {}

  /** `items` are numbered by earlier versions of the files. */
  async read(source: DiffSource, items: readonly Versioned[], signal?: AbortSignal): Promise<CurrentCode> {
    const diff = await this.diffs.read(source, signal);
    const changes = listVersionChanges(items, diff.files);
    const edits = changes.length > 0 ? await this.versions.readEdits(source, changes, signal) : [];
    return { diff, edits: new VersionEdits(changes.map((change, index) => [change, edits[index] ?? null])) };
  }
}
