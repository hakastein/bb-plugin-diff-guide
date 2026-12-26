import { findUnplaced } from "./coverage";
import { findFile, type WorktreeDiff } from "./diff";
import type { Guide } from "./guide";
import { countShownLines, findPieceProblem, listChangedLines } from "./piece";
import { formatPieces } from "./piece-notation";
import { KEY_CODE_LIMIT, type Route } from "./route";

/** Everything that keeps a guide from being published. */
export function findProblems(guide: Guide, diff: WorktreeDiff): string[] {
  return [
    ...(guide.overview === null ? ["the overview is empty"] : []),
    ...findBlockProblems(guide),
    ...guide.routes.flatMap((route) => findRouteProblems(route, diff)),
    ...formatPieces(findUnplaced(guide, diff).pieces).map((piece) => `not placed: ${piece}`),
  ];
}

function findBlockProblems(guide: Guide): string[] {
  if (guide.blocks.length === 0) return [];
  const blockIds = new Set(guide.blocks.map(({ id }) => id));
  const routesByBlock = Map.groupBy(guide.routes, ({ block }) => block ?? "");
  const problems: string[] = [];

  for (const block of guide.blocks) {
    if (block.summary === null) problems.push(`block ${block.id} has no summary`);
    const routes = routesByBlock.get(block.id) ?? [];
    if (routes.length === 0) problems.push(`block ${block.id} has no routes`);
    const routeIds = new Set(routes.map(({ id }) => id));
    for (const node of block.diagram.toState().nodes) {
      if (!routeIds.has(node.id)) problems.push(`block ${block.id}: diagram node ${node.id} is not one of its routes`);
    }
  }

  for (const route of guide.routes) {
    if (route.block === null) problems.push(`route ${route.id} is not in a block`);
  }

  for (const node of guide.diagram.toState().nodes) {
    if (!blockIds.has(node.id)) problems.push(`diagram node ${node.id} is not a block`);
  }

  return problems;
}

function findRouteProblems(route: Route, diff: WorktreeDiff): string[] {
  const missing = route.reason === null ? [`route ${route.id} has no reason`] : [];
  if (route.steps.length === 0) return [...missing, `route ${route.id} has no steps`];
  const problems = route.steps.flatMap((step) => {
    const own = step.pieces.flatMap((piece) => findPieceProblem(piece, findFile(diff, piece.file)) ?? []);
    if (step.pieces.length === 0) own.push("its code is gone");
    return own.map((problem) => `step ${route.id}/${step.number}: ${problem}`);
  });
  return [...missing, ...problems, ...findFileProblems(route, diff)];
}

function findFileProblems(route: Route, diff: WorktreeDiff): string[] {
  const paths = route.paths;
  const described = new Set(route.files.map(({ path }) => path));
  const undescribed = paths.filter((path) => findFile(diff, path) && !described.has(path));
  const keyCode = route.files.flatMap(({ path, keyCode }) => {
    const file = findFile(diff, path);
    return file && keyCode?.lines ? [{ file, piece: { ...keyCode, lines: keyCode.lines } }] : [];
  });
  const size = keyCode.reduce((sum, { file, piece }) => sum + countShownLines(file, piece), 0);
  return [
    ...undescribed.map((path) => `route ${route.id} does not describe ${path}`),
    ...[...described]
      .filter((path) => !paths.includes(path))
      .map((path) => `route ${route.id} describes ${path}, which none of its steps shows`),
    ...keyCode
      .filter(({ file, piece }) => listChangedLines(file, piece).length === 0)
      .map(({ piece }) => `route ${route.id}: the key code ${formatPieces([piece]).join()} has no changed lines`),
    ...(size > KEY_CODE_LIMIT
      ? [`route ${route.id} shows ${size} lines of key code, the limit is ${KEY_CODE_LIMIT}`]
      : []),
  ];
}
