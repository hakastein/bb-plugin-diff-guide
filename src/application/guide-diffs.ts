import type { WorktreeDiff } from "../domain/diff";
import type { DiffSource, Guide } from "../domain/guide";
import type { DiffReader } from "./ports";

/** Diffs of guides. Keeps the last one of each guide, so that editing a step does not run git. */
export class GuideDiffs {
  private readonly latest = new Map<string, WorktreeDiff>();

  constructor(private readonly reader: DiffReader) {}

  read(source: DiffSource, signal?: AbortSignal): Promise<WorktreeDiff> {
    return this.reader.read(source, signal);
  }

  remember(guideId: string, diff: WorktreeDiff): void {
    this.latest.set(guideId, diff);
  }

  async getLatest(guide: Guide, signal?: AbortSignal): Promise<WorktreeDiff> {
    return this.latest.get(guide.id) ?? (await this.refresh(guide, signal));
  }

  async refresh(guide: Guide, signal?: AbortSignal): Promise<WorktreeDiff> {
    const diff = await this.reader.read(guide.source, signal);
    this.remember(guide.id, diff);
    return diff;
  }

  forget(guideId: string): void {
    this.latest.delete(guideId);
  }
}
