import { findUnplaced, type Unplaced } from "../domain/coverage";
import { GuideError } from "../domain/guide-error";
import { ReadMarks } from "../domain/read-marks";
import { findProblems } from "../domain/readiness";
import { countDelta } from "../domain/route-files";
import type { CodeReader } from "./code-reader";
import { readCurrentGuide } from "./current-guide";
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
    const { guide, diff } = await readCurrentGuide(this.guides, this.code, this.marks, id, signal);
    return findUnplaced(guide, diff);
  }

  /** Opens the guide to its reader once every changed line is in a step. */
  async publish(id: string, signal?: AbortSignal): Promise<GuideSize> {
    const { guide, diff, files, marks } = await readCurrentGuide(this.guides, this.code, this.marks, id, signal);
    const problems = findProblems(guide, diff);
    if (problems.length > 0) throw new GuideError("incomplete", `the guide is not ready:\n${problems.join("\n")}`);
    guide.publish(this.clock.now());
    this.guides.save(guide);
    this.notifier.notifyPublished(guide);

    const readMarks = ReadMarks.from(marks);
    const filesByRoute = Map.groupBy(files, ({ route }) => route);
    const routes = guide.routes.map(({ id, steps }) => {
      const own = filesByRoute.get(id) ?? [];
      const { added, removed } = countDelta(own);
      return { id, steps: steps.length, lines: added + removed, ...readMarks.count(own) };
    });
    const blocks = guide.blocks.map(({ id }) => {
      const blockRoutes = guide.routes.filter((route) => route.block === id);
      const own = blockRoutes.flatMap((route) => filesByRoute.get(route.id) ?? []);
      const { added, removed } = countDelta(own);
      return { id, routes: blockRoutes.length, lines: added + removed, ...readMarks.count(own) };
    });
    return { routes, blocks };
  }
}
