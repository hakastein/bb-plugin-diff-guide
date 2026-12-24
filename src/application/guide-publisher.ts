import { countChangedLines, findUnplaced, type Unplaced } from "../domain/coverage";
import { GuideError } from "../domain/guide-error";
import { findProblems } from "../domain/readiness";
import { getGuide } from "./get-guide";
import type { GuideDiffs } from "./guide-diffs";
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
    private readonly diffs: GuideDiffs,
    private readonly clock: Clock,
    private readonly notifier: PublicationNotifier,
  ) {}

  async findUnplaced(id: string, signal?: AbortSignal): Promise<Unplaced> {
    const diff = await this.diffs.refresh(getGuide(this.guides, id), signal);
    return findUnplaced(getGuide(this.guides, id), diff);
  }

  /** Opens the guide to its reader once every changed line is in a step. */
  async publish(id: string, signal?: AbortSignal): Promise<RouteSize[]> {
    const diff = await this.diffs.refresh(getGuide(this.guides, id), signal);
    const guide = getGuide(this.guides, id);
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
}
