import { countChangedLines, findUnplaced } from "./coverage";
import { findFile, type WorktreeDiff } from "./diff";
import type { Guide } from "./guide";
import { findPieceProblem } from "./piece";
import { formatPieces } from "./piece-notation";
import { ROUTE_LINE_LIMIT, type Route } from "./route";

/** Everything that keeps a guide from being published. */
export function findProblems(guide: Guide, diff: WorktreeDiff): string[] {
  return [
    ...(guide.overview === null ? ["the overview is empty"] : []),
    ...guide.routes.flatMap((route) => findRouteProblems(route, diff)),
    ...formatPieces(findUnplaced(guide, diff).pieces).map((piece) => `not placed: ${piece}`),
  ];
}

function findRouteProblems(route: Route, diff: WorktreeDiff): string[] {
  const isMain = route.kind === "main";
  const missing = isMain && route.reason === null ? [`route ${route.id} has no reason`] : [];
  if (route.steps.length === 0) return [...missing, `route ${route.id} has no steps`];
  const problems = route.steps.flatMap((step) => {
    const own = step.pieces.flatMap((piece) => findPieceProblem(piece, findFile(diff, piece.file)) ?? []);
    if (step.pieces.length === 0) own.push("its code is gone");
    return own.map((problem) => `step ${route.id}/${step.number}: ${problem}`);
  });
  const size = countChangedLines(
    route.steps.flatMap((step) => step.pieces),
    diff,
  );
  if (isMain && size > ROUTE_LINE_LIMIT) {
    problems.push(`route ${route.id} has ${size} changed lines, the limit is ${ROUTE_LINE_LIMIT}; split it`);
  }
  return [...missing, ...problems];
}
