import { listLines, type LineRange } from "../../domain/line-range";
import { touches, type ChangedLine, type Side } from "../../domain/piece";
import { getChangedLine, type Row } from "./diff-rows";

export interface Fold {
  first: number;
  last: number;
  changedLines: number;
}

/** What a diff shows from top to bottom: a run of its rows or a fold. Rows are named by their place in the diff. */
export type DiffItem = { rows: LineRange } | { fold: Fold };

/** `start` and `end` open a step of rows at that end of a fold, `both` at the two of them. */
export type FoldPart = "start" | "end" | "both" | "all";

const SHOWN_CONTEXT = 3;
export const OPEN_STEP = 100;

export function listChangedRows(rows: readonly Row[]): ReadonlySet<number> {
  return addContext(rows, (index) => isChanged(rows, index));
}

export function listRouteRows(rows: readonly Row[], lines: readonly ChangedLine[]): ReadonlySet<number> {
  const own = new Set(lines);
  if (own.size === 0) return listChangedRows(rows);
  return addContext(rows, (index) => {
    const line = getChangedLine(rows[index]!);
    return line !== null && own.has(line);
  });
}

/** Nothing but the given lines, with the removed lines that new ones bring along. */
export function listPieceItems(rows: readonly Row[], lines: LineRange & { side: Side }): DiffItem[] {
  const isOwn = ({ sign, old, new: line }: Row) => {
    if (lines.side === "old") return sign !== "+" && old >= lines.from && old <= lines.to;
    if (sign !== "-") return line >= lines.from && line <= lines.to;
    return touches(lines, { from: old, to: old, after: line });
  };
  return listRuns(rows, (index) => isOwn(rows[index]!)).flatMap(({ isShown, from, to }) =>
    isShown ? [{ rows: { from, to } }] : [],
  );
}

export function listOpenedRows(rows: readonly Row[], { first, last, changedLines }: Fold, part: FoldPart): number[] {
  if (changedLines > 0) {
    const opened = addContext(rows, (index) => index >= first && index <= last && isChanged(rows, index));
    return [...opened].filter((index) => index >= first && index <= last);
  }
  if (part === "all") return listLines({ from: first, to: last });
  const start = part === "end" ? [] : listLines({ from: first, to: Math.min(last, first + OPEN_STEP - 1) });
  const end = part === "start" ? [] : listLines({ from: Math.max(first, last - OPEN_STEP + 1), to: last });
  return [...start, ...end];
}

/** Folds everything but `shown`. A separator is higher than a row, so a single unchanged row is never folded. */
export function toDiffItems(rows: readonly Row[], shown: ReadonlySet<number>): DiffItem[] {
  const items: DiffItem[] = [];
  for (const { isShown, from, to } of listRuns(rows, (index) => shown.has(index))) {
    const last = items.at(-1);
    const changedLines = isShown ? 0 : listLines({ from, to }).filter((index) => isChanged(rows, index)).length;
    if (!isShown && (to > from || changedLines > 0)) items.push({ fold: { first: from, last: to, changedLines } });
    else if (last && "rows" in last) last.rows.to = to;
    else items.push({ rows: { from, to } });
  }
  return items;
}

function listRuns(rows: readonly Row[], isShownAt: (index: number) => boolean): (LineRange & { isShown: boolean })[] {
  const runs: (LineRange & { isShown: boolean })[] = [];
  for (const index of rows.keys()) {
    const isShown = isShownAt(index);
    const last = runs.at(-1);
    if (last?.isShown === isShown) last.to = index;
    else runs.push({ isShown, from: index, to: index });
  }
  return runs;
}

function isChanged(rows: readonly Row[], index: number): boolean {
  return rows[index]?.sign !== " ";
}

function addContext(rows: readonly Row[], isPicked: (index: number) => boolean): Set<number> {
  const shown = new Set<number>();
  for (const index of rows.keys()) {
    if (!isPicked(index)) continue;
    const from = Math.max(0, index - SHOWN_CONTEXT);
    const to = Math.min(rows.length - 1, index + SHOWN_CONTEXT);
    for (const near of listLines({ from, to })) {
      if (near === index || !isChanged(rows, near)) shown.add(near);
    }
  }
  return shown;
}
