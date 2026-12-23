import { countChangedLines, findUnplaced, type Unplaced } from "../domain/coverage";
import type { WorktreeDiff } from "../domain/diff";
import { Guide, type DiffSource } from "../domain/guide";
import { parsePieces } from "../domain/piece-notation";
import type { StepDraft, StepState } from "../domain/route";
import { getGuide } from "./get-guide";
import type { GuideDiffs } from "./guide-diffs";
import type { Clock, GuideRepository, IdGenerator } from "./ports";

export interface GuideDraft extends DiffSource {
  threadId: string | null;
  title: string;
  overview?: string | undefined;
}

export interface StepRef {
  route: string;
  number: number;
}

/** A step as its author types it: pieces are in the piece notation. */
export type StepText = Omit<StepDraft, "pieces"> & { pieces: string[] };

export interface StepReport extends StepRef {
  stepLines: number;
  routeLines: number;
  unplacedLines: number;
}

export class GuideEditor {
  constructor(
    private readonly guides: GuideRepository,
    private readonly diffs: GuideDiffs,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async create(draft: GuideDraft, signal?: AbortSignal): Promise<{ guide: Guide; unplaced: Unplaced }> {
    const diff = await this.diffs.read(draft, signal);
    const guide = Guide.create({ ...draft, id: this.ids.next(), worktree: diff.worktree }, this.clock.now());
    this.guides.save(guide);
    this.diffs.remember(guide.id, diff);
    return { guide, unplaced: findUnplaced(guide, diff) };
  }

  /** Loads the guide, changes it and saves it in one go; a change that throws leaves the guide as it was. */
  edit<T>(id: string, change: (guide: Guide) => T): T {
    const guide = getGuide(this.guides, id);
    const result = change(guide);
    guide.touch(this.clock.now());
    this.guides.save(guide);
    return result;
  }

  async changeBase(id: string, base: string, signal?: AbortSignal): Promise<void> {
    const diff = await this.diffs.read({ ...getGuide(this.guides, id).source, base }, signal);
    this.edit(id, (guide) => guide.update({ base }));
    this.diffs.remember(id, diff);
  }

  async addStep(
    id: string,
    routeId: string,
    { pieces, ...draft }: StepText,
    signal?: AbortSignal,
  ): Promise<StepReport> {
    const diff = await this.diffs.getLatest(getGuide(this.guides, id), signal);
    return this.edit(id, (guide) => {
      const step = guide.route(routeId).addStep({ ...draft, pieces: parsePieces(pieces, diff) });
      return reportStep(guide, routeId, step, diff);
    });
  }

  async updateStep(
    id: string,
    ref: StepRef,
    { pieces, ...changes }: Partial<StepText>,
    signal?: AbortSignal,
  ): Promise<StepReport> {
    const diff = await this.diffs.getLatest(getGuide(this.guides, id), signal);
    return this.edit(id, (guide) => {
      const parsed = pieces && { pieces: parsePieces(pieces, diff) };
      const step = guide.route(ref.route).updateStep(ref.number, { ...changes, ...parsed });
      return reportStep(guide, ref.route, step, diff);
    });
  }

  delete(id: string): void {
    this.guides.delete(getGuide(this.guides, id).id);
    this.diffs.forget(id);
  }
}

function reportStep(guide: Guide, routeId: string, step: StepState, diff: WorktreeDiff): StepReport {
  const pieces = guide.route(routeId).steps.flatMap((each) => each.pieces);
  return {
    route: routeId,
    number: step.number,
    stepLines: countChangedLines(step.pieces, diff),
    routeLines: countChangedLines(pieces, diff),
    unplacedLines: findUnplaced(guide, diff).lines,
  };
}
