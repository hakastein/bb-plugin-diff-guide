import { countChangedLines, findUnplaced, type Unplaced } from "../domain/coverage";
import { GuideError } from "../domain/guide-error";
import { findProblems } from "../domain/readiness";
import type { WorktreeDiff } from "../domain/diff";
import type { Guide } from "../domain/guide";
import { getGuide } from "./get-guide";
import type { CodeReader } from "./code-reader";
import type { Clock, GuideRepository, PublicationNotifier, ReadMarkRepository } from "./ports";

interface Size {
  id: string;
  lines: number;
  read: number;
  total: number;
}

export interface RouteSize extends Size {
  steps: number;
}

export interface BlockSize extends Size {
  routes: number;
}

export interface GuideSize {
  routes: RouteSize[];
  blocks: BlockSize[];
}

/** Compares guides with the code as it is now. */
export class GuidePublisher {
  constructor(
    private readonly guides: GuideRepository,
    private readonly code: CodeReader,
    private readonly marks: ReadMarkRepository,
    private readonly clock: Clock,
    private readonly notifier: PublicationNotifier,
  ) {}

  async findUnplaced(id: string, signal?: AbortSignal): Promise<Unplaced> {
    const { guide, diff } = await this.readMoved(id, signal);
    return findUnplaced(guide, diff);
  }

  /** Opens the guide to its reader once every changed line is in a step. */
  async publish(id: string, signal?: AbortSignal): Promise<GuideSize> {
    const { guide, diff } = await this.readMoved(id, signal);
    const problems = findProblems(guide, diff);
    if (problems.length > 0) throw new GuideError("incomplete", `the guide is not ready:\n${problems.join("\n")}`);
    guide.publish(this.clock.now());
    this.guides.save(guide);
    this.notifier.notifyPublished(guide);
    const routes = guide.routes.map(({ id, steps }) => ({
      id,
      steps: steps.length,
      lines: countChangedLines(
        steps.flatMap((step) => step.pieces),
        diff,
      ),
      read: 0,
      total: 0,
    }));
    return { routes, blocks: [] };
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
