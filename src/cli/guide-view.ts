import type { GuideProgress } from "../application/guide-reader";
import type { Unplaced } from "../domain/coverage";
import type { Guide } from "../domain/guide";
import { formatPieces } from "../domain/piece-notation";
import type { RouteState, StepState } from "../domain/route";

export function describeGuide(guide: Guide) {
  const { id, title, worktree, base, publishedAt, overview, routes, nodes, edges } = guide.toState();
  return {
    guide: id,
    title,
    worktree,
    base,
    published: publishedAt,
    overview,
    routes: routes.map(describeRoute),
    ...(nodes.length > 0 && {
      nodes: Object.fromEntries(nodes.map((node) => [node.id, node.title])),
      edges: edges.map(({ from, to, title }) => ({ from, to, ...(title !== null && { title }) })),
    }),
  };
}

export function describeListed({ guide, progress }: GuideProgress) {
  return {
    guide: guide.id,
    title: guide.title,
    worktree: guide.worktree,
    base: guide.base,
    updated: guide.updatedAt,
    published: guide.publishedAt,
    ...("problem" in progress
      ? progress
      : { merged: progress.isMerged, read_lines: progress.read, changed_lines: progress.total }),
  };
}

function describeRoute(route: RouteState) {
  return {
    route: route.id,
    title: route.title,
    ...(route.kind === "mechanical" && { kind: route.kind }),
    steps: route.steps.map((step) => describeStep(route.id, step)),
  };
}

function describeStep(routeId: string, { number, title, note, pieces }: StepState) {
  return { step: `${routeId}/${number}`, title, ...(note !== null && { note }), pieces: formatPieces(pieces) };
}

export function describeUnplaced({ lines, pieces }: Unplaced) {
  return { unplaced_lines: lines, unplaced: formatPieces(pieces) };
}
