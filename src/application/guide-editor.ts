import { countChangedLines, findUnplaced, type Unplaced } from "../domain/coverage";
import { Guide, type DiffSource, type StepRef } from "../domain/guide";
import { parsePiece, parsePieces } from "../domain/piece-notation";
import type { StepDraft } from "../domain/route";
import { getGuide } from "./get-guide";
import type { CodeReader, CurrentCode } from "./code-reader";
import type { Clock, GuideRepository, IdGenerator } from "./ports";

export interface GuideDraft extends DiffSource {
  threadId: string | null;
  title: string;
  overview?: string | undefined;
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
    private readonly code: CodeReader,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async create(draft: GuideDraft, signal?: AbortSignal): Promise<{ guide: Guide; unplaced: Unplaced }> {
    const { diff } = await this.code.read(draft, [], signal);
    const guide = Guide.create({ ...draft, id: this.ids.next(), worktree: diff.worktree }, this.clock.now());
    this.guides.save(guide);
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
    await this.code.read({ ...getGuide(this.guides, id).source, base }, [], signal);
    this.edit(id, (guide) => guide.update({ base }));
  }

  async addStep(
    id: string,
    routeId: string,
    { pieces, ...draft }: StepText,
    signal?: AbortSignal,
  ): Promise<StepReport> {
    const code = await this.readCode(id, signal);
    const { number } = this.edit(id, (guide) =>
      guide.route(routeId).addStep({ ...draft, pieces: parsePieces(pieces, code.diff) }),
    );
    return this.reportStep(id, { route: routeId, number }, code);
  }

  async updateStep(
    id: string,
    ref: StepRef,
    { pieces, ...changes }: Partial<StepText>,
    signal?: AbortSignal,
  ): Promise<StepReport> {
    const code = await this.readCode(id, signal);
    this.edit(id, (guide) => {
      const parsed = pieces && { pieces: parsePieces(pieces, code.diff) };
      guide.route(ref.route).updateStep(ref.number, { ...changes, ...parsed });
    });
    return this.reportStep(id, ref, code);
  }

  /** `target` is a file, with the lines of its key code if there are any: `src/a.ts:10-14`. */
  async describeFile(id: string, routeId: string, target: string, note: string, signal?: AbortSignal): Promise<string> {
    const { diff } = await this.readCode(id, signal);
    const piece = parsePiece(target, diff);
    this.edit(id, (guide) => guide.route(routeId).describeFile(piece, note));
    return piece.file;
  }

  delete(id: string): void {
    this.guides.delete(getGuide(this.guides, id).id);
  }

  private readCode(id: string, signal?: AbortSignal): Promise<CurrentCode> {
    const { source, placements } = getGuide(this.guides, id);
    return this.code.read(source, placements, signal);
  }

  private reportStep(id: string, ref: StepRef, { diff, edits }: CurrentCode): StepReport {
    const guide = getGuide(this.guides, id);
    guide.follow(diff.files, edits);
    const route = guide.route(ref.route);
    return {
      ...ref,
      stepLines: countChangedLines(route.step(ref.number).pieces, diff),
      routeLines: countChangedLines(
        route.steps.flatMap((step) => step.pieces),
        diff,
      ),
      unplacedLines: findUnplaced(guide, diff).lines,
    };
  }
}
