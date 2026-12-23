import { hasChangedLines, type ChangedFile, type Range, type WorktreeDiff } from "./diff";

export const LIMITS = { title: 80, note: 160, overview: 1500, routeLines: 400 } as const;

/** A line range of a changed file, or the whole file when `lines` is null. */
export interface Piece {
  file: string;
  lines: (Range & { side: "new" | "old" }) | null;
}

export interface Step {
  number: number;
  title: string;
  note: string | null;
  pieces: Piece[];
}

export type RouteKind = "main" | "mechanical";

export interface Route {
  id: string;
  title: string;
  kind: RouteKind;
  steps: Step[];
}

export interface Guide {
  id: string;
  hostId: string;
  threadId: string | null;
  worktree: string;
  base: string;
  title: string;
  overview: string | null;
  updatedAt: string;
  publishedAt: string | null;
  routes: Route[];
  nodes: { id: string; title: string }[];
  edges: { from: string; to: string; title: string | null }[];
}

/** Reads `src/a.ts`, `src/a.ts:10-42,50` or `src/a.ts:old:8-9`. */
export function parsePieces(text: string, diff: WorktreeDiff): Piece[] {
  const files = new Map(diff.files.map((file) => [file.path, file]));
  if (files.has(text)) return [{ file: text, lines: null }];
  const match = /^(.+?):(old:)?(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)$/.exec(text);
  const path = match?.[1] ?? text;
  const file = files.get(path);
  if (file === undefined) throw new Error(`${path} is not changed in this diff`);
  const side = match?.[2] ? "old" : "new";
  return match![3]!.split(",").map((part) => {
    const [from, to = from] = part.split("-").map(Number) as [number, number?];
    const piece: Piece = { file: path, lines: { side, from, to } };
    const problem = checkPiece(piece, file);
    if (problem !== null) throw new Error(problem);
    return piece;
  });
}

/** Writes pieces the way `parsePieces` reads them, ranges of one file and side together. */
export function formatPieces(pieces: readonly Piece[]): string[] {
  const groups = Map.groupBy(pieces, ({ file, lines }) =>
    lines === null ? file : lines.side === "old" ? `${file}:old:` : `${file}:`,
  );
  return [...groups].map(([prefix, group]) => prefix + group.flatMap(({ lines }) => lines ?? []).map(formatRange).join(","));
}

function formatRange({ from, to }: Range): string {
  return from === to ? `${from}` : `${from}-${to}`;
}

function checkPiece({ file: path, lines }: Piece, file: ChangedFile | undefined): string | null {
  if (file === undefined) return `${path} is not changed in this diff`;
  if (lines === null) return null;
  if (!hasChangedLines(file)) return `${path} has no changed lines; place the whole file as ${path}`;
  const length = lines.side === "new" ? file.newLines : file.oldLines;
  if (lines.from < 1 || lines.from > lines.to) return `${path}: ${formatRange(lines)} is not a line range`;
  if (lines.to > length) return `${path}: ${formatRange(lines)} ends after the last line, ${length}, of the ${lines.side} side`;
  return null;
}

/**
 * Changed lines a piece contains, as `+<new line>` and `-<old line>`. A new-side piece
 * includes the removed lines that the diff shows inside it or at its edges.
 */
function changedLines(file: ChangedFile, { lines }: Piece): string[] {
  if (lines === null) return [...number("+", file.added), ...number("-", file.removed)];
  if (lines.side === "old") return number("-", clip(file.removed, lines));
  return [...number("+", clip(file.added, lines)), ...number("-", file.removed.filter((range) => touches(lines, range.after)))];
}

function touches({ from, to }: Range, after: number): boolean {
  return after >= from - 1 && after <= to;
}

function number(sign: "+" | "-", ranges: readonly Range[]): string[] {
  return ranges.flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => `${sign}${from + i}`));
}

function clip(ranges: readonly Range[], { from, to }: Range): Range[] {
  return ranges
    .map((range) => ({ from: Math.max(range.from, from), to: Math.min(range.to, to) }))
    .filter((range) => range.from <= range.to);
}

export function countRouteLines(route: Route, diff: WorktreeDiff): number {
  const pieces = Map.groupBy(route.steps.flatMap((step) => step.pieces), (piece) => piece.file);
  return diff.files.reduce(
    (sum, file) => sum + new Set(pieces.get(file.path)?.flatMap((piece) => changedLines(file, piece))).size,
    0,
  );
}

/** Changes that no step contains: how many lines, and the pieces that would place them. */
export function findUnplaced(guide: Guide, diff: WorktreeDiff): { lines: number; pieces: Piece[] } {
  const placed = Map.groupBy(
    guide.routes.flatMap((route) => route.steps.flatMap((step) => step.pieces)),
    (piece) => piece.file,
  );
  let count = 0;
  const pieces: Piece[] = [];
  for (const file of diff.files) {
    const own = placed.get(file.path) ?? [];
    if (!hasChangedLines(file)) {
      if (own.length === 0) pieces.push({ file: file.path, lines: null });
      continue;
    }
    const seen = new Set(own.flatMap((piece) => changedLines(file, piece)));
    const added = file.added.flatMap((range) => missing(range, (line) => seen.has(`+${line}`)));
    const removed = file.removed.flatMap((range) =>
      missing(range, (line) => seen.has(`-${line}`)).map((left) => ({ ...left, after: range.after })),
    );
    count += [...added, ...removed].reduce((sum, { from, to }) => sum + to - from + 1, 0);
    const alone = removed.filter(({ after }) => !added.some((range) => touches(range, after)));
    pieces.push(
      ...added.map((range): Piece => ({ file: file.path, lines: { side: "new", ...range } })),
      ...alone.map(({ from, to }): Piece => ({ file: file.path, lines: { side: "old", from, to } })),
    );
  }
  return { lines: count, pieces };
}

function missing({ from, to }: Range, isPlaced: (line: number) => boolean): Range[] {
  const result: Range[] = [];
  let open: Range | null = null;
  for (let line = from; line <= to; line++) {
    if (isPlaced(line)) open = null;
    else if (open) open.to = line;
    else result.push((open = { from: line, to: line }));
  }
  return result;
}

/** Everything that keeps the guide from being published, in words the author can act on. */
export function findProblems(guide: Guide, diff: WorktreeDiff): string[] {
  const files = new Map(diff.files.map((file) => [file.path, file]));
  const problems: string[] = [];
  if (guide.overview === null) problems.push("the overview is empty");
  for (const route of guide.routes) {
    if (route.steps.length === 0) problems.push(`route ${route.id} has no steps`);
    for (const step of route.steps) {
      for (const piece of step.pieces) {
        const problem = checkPiece(piece, files.get(piece.file));
        if (problem !== null) problems.push(`step ${route.id}/${step.number}: ${problem}`);
      }
    }
    const size = countRouteLines(route, diff);
    if (route.kind === "main" && size > LIMITS.routeLines) {
      problems.push(`route ${route.id} has ${size} changed lines, the limit is ${LIMITS.routeLines}; split it`);
    }
  }
  problems.push(...formatPieces(findUnplaced(guide, diff).pieces).map((piece) => `not placed: ${piece}`));
  return problems;
}
