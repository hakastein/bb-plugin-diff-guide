import { countChangedLines, findUnplaced, type Unplaced } from "../domain/coverage";
import { GuideError } from "../domain/guide-error";
import { findProblems } from "../domain/readiness";
import type { WorktreeDiff } from "../domain/diff";
import type { Guide } from "../domain/guide";
import { getGuide } from "./get-guide";
import type { CodeReader } from "./code-reader";
import type { Clock, GuideRepository, PublicationNotifier } from "./ports";

export interface RouteSize {
  id: string;
  steps: number;
  lines: number;
}

/** Compares guides with the code as it is now. */
export class GuidePublisher {
  constructor(
    private readonly guides: GuideRepository,
    private readonly code: CodeReader,
    private readonly clock: Clock,
    private readonly notifier: PublicationNotifier,
  ) {}

  async findUnplaced(id: string, signal?: AbortSignal): Promise<Unplaced> {
    const { guide, diff } = await this.readMoved(id, signal);
    return findUnplaced(guide, diff);
  }

  /** Opens the guide to its reader once every changed line is in a step. */
  async publish(id: string, signal?: AbortSignal): Promise<RouteSize[]> {
    const { guide, diff } = await this.readMoved(id, signal);
    const problems = findProblems(guide, diff);
    if (problems.length > 0) throw new GuideError("incomplete", `the guide is not ready:\n${problems.join("\n")}`);
    guide.publish(this.clock.now());
    this.guides.save(guide);
    this.notifier.notifyPublished(guide);
    return guide.routes.map(({ id, steps }) => ({
      id,
      steps: steps.length,
      lines: countChangedLines(
        steps.flatMap((step) => step.pieces),
        diff,
      ),
    }));
  }

  /** The guide with its steps moved to the code as it is now. */
  private async readMoved(id: string, signal?: AbortSignal): Promise<{ guide: Guide; diff: WorktreeDiff }> {
    const { source, placements } = getGuide(this.guides, id);
    const { diff, edits } = await this.code.read(source, placements, signal);
    const guide = getGuide(this.guides, id);
    guide.follow(diff.files, edits);
    return { guide, diff };
  }
}
