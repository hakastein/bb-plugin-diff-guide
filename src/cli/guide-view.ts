import type { GuideCheck, GuideProgress } from "../application/guide-reader";
import type { BlockState } from "../domain/block";
import type { Unplaced } from "../domain/coverage";
import type { StepRef } from "../domain/guide";
import { formatPieces } from "../domain/piece-notation";
import { ReadMarks } from "../domain/read-marks";
import type { FileNote, RouteState, StepState } from "../domain/route";
import type { RouteFile } from "../domain/route-files";
import { formatStepRef } from "./step-ref";

export function describeGuide(check: GuideCheck) {
  const { id, title, worktree, base, moves, publishedAt, overview, blocks, routes, nodes, edges } = check.guide;
  const edited = new Set("edited" in check ? check.edited.map(formatStepRef) : []);
  const progress =
    "files" in check
      ? { marks: ReadMarks.from(check.marks), byRoute: Map.groupBy(check.files, ({ route }) => route) }
      : null;
  return {
    guide: id,
    title,
    worktree,
    base,
    published: publishedAt,
    ...(moves.length > 0 && { moves: Object.fromEntries(moves.map(({ from, to }) => [from, to])) }),
    ...("problem" in check && { problem: check.problem }),
    overview,
    ...(blocks.length > 0 && {
      blocks: blocks.map((block) => describeBlock(block, routes, progress)),
    }),
    routes: routes.map((route) => describeRoute(route, edited, progress)),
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
      : {
          merged: progress.isMerged,
          ...(progress.blocks > 0 && { blocks: progress.blocks }),
          read_files: progress.read,
          total_files: progress.total,
          changed_lines: progress.changedLines,
        }),
  };
}

type ReadProgress = { marks: ReadMarks; byRoute: Map<string, RouteFile[]> } | null;

function describeBlock(block: BlockState, routes: readonly RouteState[], progress: ReadProgress) {
  const counts = progress
    ? progress.marks.count(
        routes.filter((route) => route.block === block.id).flatMap((route) => progress.byRoute.get(route.id) ?? []),
      )
    : null;
  return {
    block: block.id,
    title: block.title,
    ...(block.summary !== null && { summary: block.summary }),
    ...(block.nodes.length > 0 && {
      nodes: Object.fromEntries(block.nodes.map((node) => [node.id, node.title])),
      edges: block.edges.map(({ from, to, title }) => ({ from, to, ...(title !== null && { title }) })),
    }),
    ...(counts && { read_files: counts.read, total_files: counts.total }),
  };
}

function describeRoute(route: RouteState, edited: ReadonlySet<string>, progress: ReadProgress) {
  const counts = progress ? progress.marks.count(progress.byRoute.get(route.id) ?? []) : null;
  return {
    route: route.id,
    ...(route.block !== null && { block: route.block }),
    title: route.title,
    ...(route.reason !== null && { reason: route.reason }),
    ...(route.flow !== null && { flow: route.flow }),
    ...(route.files.length > 0 && { files: route.files.map(describeFile) }),
    steps: route.steps.map((step) => describeStep({ route: route.id, number: step.number }, step, edited)),
    ...(counts && { read_files: counts.read, total_files: counts.total }),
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
