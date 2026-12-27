import type { DiffLineAnnotation } from "@pierre/diffs";
import type { ChangedFile } from "../../domain/diff";
import { listOwners, type ReadingRoute, type RouteFile } from "../state/reading-plan";
import { formatRow, isRowOf, listRows, type Row, type RowId } from "./diff-rows";
import { SHOWN_CONTEXT } from "./parse-file-patch";

export interface CodeNote {
  route: string;
  /** Null when the file belongs to one route only. */
  title: string | null;
  /** Null where only the title of the route stands. */
  text: string | null;
}

export type PlacedNotes = DiffLineAnnotation<CodeNote[]>;

export interface FileNotes {
  placed: PlacedNotes[];
  unplaced: CodeNote[];
  keyRows: ReadonlySet<RowId>;
}

const TITLED_LINES = 3;

export function placeNotes(file: ChangedFile, routes: readonly ReadingRoute[]): FileNotes {
  const rows = listRows(file);
  const owners = listOwners(routes, file.path);
  const starts: { index: number; note: CodeNote; isOld?: boolean }[] = [];
  const unplaced: CodeNote[] = [];
  const keyRows = new Set<RowId>();

  for (const { route, item } of owners) {
    const title = owners.length > 1 ? route.title : null;
    const runs = findRuns(rows, item);
    const { noteAt, key, others } = findPlaces(rows, item, runs);
    if (item.note !== null) {
      const note = { route: route.id, title, text: item.note };
      if (noteAt === undefined) unplaced.push(note);
      else starts.push({ index: noteAt, note, isOld: item.keyCode?.lines.side === "old" });
      for (const row of key) keyRows.add(formatRow(row));
    }
    if (title === null) continue;
    for (const run of item.note === null ? runs : others) {
      if (run.length >= TITLED_LINES) starts.push({ index: run[0], note: { route: route.id, title, text: null } });
    }
  }

  const placed: PlacedNotes[] = [];
  for (const { index, note, isOld = false } of starts.sort((a, b) => a.index - b.index)) {
    const place = findLineAbove(rows, index, isOld);
    const same = placed.find(({ side, lineNumber }) => side === place.side && lineNumber === place.lineNumber);
    if (same) same.metadata.push(note);
    else placed.push({ ...place, metadata: [note] });
  }
  return { placed, unplaced, keyRows };
}

type Run = [number, ...number[]];

function findRuns(rows: readonly Row[], { lines }: RouteFile): Run[] {
  const own = new Set<RowId>(lines);
  const runs: Run[] = [];
  let current: Run | null = null;
  let unchanged = 0;
  for (const [index, row] of rows.entries()) {
    if (row.sign === " ") {
      unchanged += 1;
      if (unchanged > 2 * SHOWN_CONTEXT) current = null;
      continue;
    }
    unchanged = 0;
    if (!own.has(formatRow(row))) current = null;
    else if (current) current.push(index);
    else runs.push((current = [index]));
  }
  return runs;
}

function findPlaces(
  rows: readonly Row[],
  item: RouteFile,
  runs: Run[],
): { noteAt?: number; key: Row[]; others: Run[] } {
  const isKey = item.keyCode ? isRowOf(item.keyCode.lines) : () => false;
  const keyAt = rows.findIndex((row, index) => isKey(row) && isShown(rows, index) && isShown(rows, index - 1));
  if (keyAt >= 0) {
    return {
      noteAt: keyAt,
      key: rows.filter(isKey),
      others: runs.filter((run) => !run.some((index) => isKey(rows[index]!))),
    };
  }
  const [longest, ...others] = runs.toSorted((a, b) => b.length - a.length);
  return longest ? { noteAt: longest[0], key: [], others } : { key: [], others };
}

/** Whether a row is outside the folded code; the top of the file counts as shown. */
function isShown(rows: readonly Row[], index: number): boolean {
  if (index < 0) return true;
  return rows.slice(Math.max(0, index - SHOWN_CONTEXT), index + SHOWN_CONTEXT + 1).some(({ sign }) => sign !== " ");
}

/** The viewer shows an annotation under a line; line 0 is the top of the file. */
function findLineAbove(rows: readonly Row[], index: number, isOld: boolean): Pick<PlacedNotes, "side" | "lineNumber"> {
  const start = rows[index]!;
  const before = rows[index - 1]?.sign;
  const underRemoved = { side: "deletions", lineNumber: start.old - 1 } as const;
  if (start.sign === "+") return { side: "additions", lineNumber: start.new - 1 };
  if (before === "-" || (isOld && start.sign === "-")) return underRemoved;
  if (start.sign === " ") return { side: "additions", lineNumber: start.new - 1 };
  const isReplaced = before === "+" || rows.find(({ sign }, next) => next > index && sign !== "-")?.sign === "+";
  return isReplaced ? { side: "additions", lineNumber: start.new } : underRemoved;
}
