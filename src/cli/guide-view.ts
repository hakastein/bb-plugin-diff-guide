import type { GuideCheck, GuideProgress } from "../application/guide-reader";
import type { Unplaced } from "../domain/coverage";
import type { StepRef } from "../domain/guide";
import { formatPieces } from "../domain/piece-notation";
import type { FileNote, RouteState, StepState } from "../domain/route";
import { formatStepRef } from "./step-ref";

export function describeGuide(check: GuideCheck) {
  const { id, title, worktree, base, moves, publishedAt, overview, routes, nodes, edges } = check.guide;
  const edited = new Set("edited" in check ? check.edited.map(formatStepRef) : []);
  return {
    guide: id,
    title,
    worktree,
    base,
    published: publishedAt,
    ...(moves.length > 0 && { moves: Object.fromEntries(moves.map(({ from, to }) => [from, to])) }),
    ...("problem" in check && { problem: check.problem }),
    overview,
    routes: routes.map((route) => describeRoute(route, edited)),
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

function describeRoute(route: RouteState, edited: ReadonlySet<string>) {
  return {
    route: route.id,
    title: route.title,
    ...(route.reason !== null && { reason: route.reason }),
    ...(route.flow !== null && { flow: route.flow }),
    ...(route.kind === "mechanical" && { kind: route.kind }),
    ...(route.files.length > 0 && { files: route.files.map(describeFile) }),
    steps: route.steps.map((step) => describeStep({ route: route.id, number: step.number }, step, edited)),
  };
}

function describeFile({ path, note, keyCode }: FileNote) {
  return {
    file: path,
    note,
    ...(keyCode && { key_code: formatPieces([keyCode]).join() }),
  };
}

function describeStep(ref: StepRef, { title, note, pieces }: StepState, edited: ReadonlySet<string>) {
  const step = formatStepRef(ref);
  return {
    step,
    title,
    ...(edited.has(step) && { edited: true }),
    ...(note !== null && { note }),
    pieces: formatPieces(pieces),
  };
}

export function describeUnplaced({ lines, pieces }: Unplaced) {
  return { unplaced_lines: lines, unplaced: formatPieces(pieces) };
}
