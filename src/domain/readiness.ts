import { countChangedLines, findUnplaced } from "./coverage";
import { findFile, type WorktreeDiff } from "./diff";
import type { Guide } from "./guide";
import { countShownLines, findPieceProblem, listChangedLines } from "./piece";
import { formatPieces } from "./piece-notation";
import { KEY_CODE_LIMIT, ROUTE_LINE_LIMIT, type Route } from "./route";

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
  return [...missing, ...problems, ...findFileProblems(route, diff)];
}

function findFileProblems(route: Route, diff: WorktreeDiff): string[] {
  const paths = route.paths;
  const described = new Set(route.files.map(({ path }) => path));
  const undescribed = route.kind === "main" ? paths.filter((path) => findFile(diff, path) && !described.has(path)) : [];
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
