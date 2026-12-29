import type { ChangedFile } from "../../domain/diff";
import type { ChangedLine, Side } from "../../domain/piece";
import { listOwners, type ReadingRoute, type RouteFile } from "../state/reading-plan";
import { findFold, listChangedRows, listRouteRows, SHOWN_CONTEXT, toDiffItems, type DiffItem } from "./diff-items";
import { getChangedLine, isRowOf, listRows, type Row } from "./diff-rows";

export interface CodeNote {
  route: string;
  /** Null when the file belongs to one route only. */
  title: string | null;
  /** Null where only the title of the route stands. */
  text: string | null;
  /** The folded row that brings the note of another route than the open one. */
  opensWith?: number;
}

/** Notes that stand above `row`; in two columns, in the column of `side`. */
export interface PlacedNotes {
  row: number;
  side: Side;
  notes: CodeNote[];
}

export interface FileNotes {
  placed: readonly PlacedNotes[];
  unplaced: readonly CodeNote[];
  keyRows: ReadonlySet<number>;
  /** Key lines of other routes than the open one that are shown before their note is. */
  waitingKeyRows: readonly { opensWith: number; rows: readonly number[] }[];
}

const TITLED_LINES = 3;
const EMPTY_NOTES: FileNotes = {
  placed: Object.freeze([]),
  unplaced: Object.freeze([]),
  keyRows: new Set(),
  waitingKeyRows: Object.freeze([]),
};

function hasRouteTitle(owners: readonly { route: ReadingRoute; item: RouteFile }[]): boolean {
  return owners.length > 1;
}

function hasAnyNote(owners: readonly { route: ReadingRoute; item: RouteFile }[]): boolean {
  return owners.some(({ item }) => item.note !== null);
}

export function placeNotes(file: ChangedFile, routes: readonly ReadingRoute[], openRoute?: string): FileNotes {
  const owners = listOwners(routes, file.path);
  if (!hasRouteTitle(owners) && !hasAnyNote(owners)) return EMPTY_NOTES;
  const rows = listRows(file);
  const starts: { index: number; note: CodeNote; isOld?: boolean }[] = [];
  const unplaced: CodeNote[] = [];
  const keyRows = new Set<number>();
  const waitingKeyRows: { opensWith: number; rows: number[] }[] = [];
  const open = owners.find(({ route }) => route.id === openRoute);
  const items = open ? toDiffItems(rows, listRouteRows(rows, open.item.lines)) : [];
  const openLines = new Set(open?.item.lines);
  const changes = toDiffItems(rows, listChangedRows(rows));

  const showTitle = hasRouteTitle(owners);
  for (const { route, item } of owners) {
    const title = showTitle ? route.title : null;
    const runs = findRuns(rows, item);
    const { noteAt, key, others } = findPlaces(rows, changes, item, runs);
    const unshared = runs.flat().filter((row) => !openLines.has(getChangedLine(rows[row]!)!));
    const folded = new Set(unshared.filter((row) => findFold(items, row) !== null));
    const start = (index: number, text: string | null): CodeNote => {
      const opensWith = findOpeningRow(items, { unshared, folded }, index);
      return { route: route.id, title, text, ...(opensWith !== undefined && { opensWith }) };
    };
    if (item.note !== null) {
      if (noteAt === undefined) unplaced.push({ route: route.id, title, text: item.note });
      else {
        const note = start(noteAt, item.note);
        starts.push({ index: noteAt, note, isOld: item.keyCode?.lines.side === "old" });
        const { opensWith } = note;
        const waiting = opensWith === undefined ? [] : key.filter((row) => findFold(items, row) === null);
        if (opensWith !== undefined && waiting.length > 0) waitingKeyRows.push({ opensWith, rows: waiting });
        for (const row of key) if (!waiting.includes(row)) keyRows.add(row);
      }
    }
    if (title === null) continue;
    for (const run of item.note === null ? runs : others) {
      if (run.length >= TITLED_LINES) starts.push({ index: run[0], note: start(run[0], null) });
    }
  }

  const placed: PlacedNotes[] = [];
  for (const { index, note, isOld = false } of starts.sort((a, b) => a.index - b.index)) {
    const side = findNoteSide(rows, index, isOld);
    const same = placed.find((other) => other.row === index && other.side === side);
    if (same) same.notes.push(note);
    else placed.push({ row: index, side, notes: [note] });
  }
  return { placed, unplaced, keyRows, waitingKeyRows };
}

/** The key lines to mark while `items` are shown. */
export function listKeyRows(
  { keyRows, waitingKeyRows }: Pick<FileNotes, "keyRows" | "waitingKeyRows">,
  items: readonly DiffItem[],
): ReadonlySet<number> {
  return new Set([
    ...keyRows,
    ...waitingKeyRows.flatMap(({ opensWith, rows }) => (findFold(items, opensWith) === null ? rows : [])),
  ]);
}

/**
 * `unshared` holds the changed rows of the note's route that the open route does not have, `folded` those of them inside
 * a fold. The note can stand at a row that is shown before the code of its route is.
 */
function findOpeningRow(
  items: readonly DiffItem[],
  { unshared, folded }: { unshared: readonly number[]; folded: ReadonlySet<number> },
  index: number,
): number | undefined {
  if (folded.size === 0) return undefined;
  if (findFold(items, index) !== null) return index;
  const next = unshared.find((row) => row >= index) ?? unshared.at(-1);
  return next !== undefined && folded.has(next) ? next : undefined;
}

type Run = [number, ...number[]];

function findRuns(rows: readonly Row[], { lines }: RouteFile): Run[] {
  const own = new Set<ChangedLine>(lines);
  const runs: Run[] = [];
  let current: Run | null = null;
  let unchanged = 0;
  for (const [index, row] of rows.entries()) {
    const line = getChangedLine(row);
    if (line === null) {
      unchanged += 1;
      if (unchanged > 2 * SHOWN_CONTEXT) current = null;
      continue;
    }
    unchanged = 0;
    if (!own.has(line)) current = null;
    else if (current) current.push(index);
    else runs.push((current = [index]));
  }
  return runs;
}

function findPlaces(
  rows: readonly Row[],
  changes: readonly DiffItem[],
  item: RouteFile,
  runs: Run[],
): { noteAt?: number; key: number[]; others: Run[] } {
  const isKey = item.keyCode ? isRowOf(item.keyCode.lines) : () => false;
  const isShown = (index: number) => findFold(changes, index) === null;
  const keyAt = rows.findIndex((row, index) => isKey(row) && isShown(index) && isShown(index - 1));
  if (keyAt >= 0) {
    return {
      noteAt: keyAt,
      key: [...rows.keys()].filter((index) => isKey(rows[index]!)),
      others: runs.filter((run) => !run.some((index) => isKey(rows[index]!))),
    };
  }
  const [longest, ...others] = runs.toSorted((a, b) => b.length - a.length);
  return longest ? { noteAt: longest[0], key: [], others } : { key: [], others };
}

function findNoteSide(rows: readonly Row[], index: number, isOld: boolean): Side {
  if (rows[index]!.sign !== "-") return "new";
  const before = rows[index - 1]?.sign;
  if (before === "-" || isOld) return "old";
  const isReplaced = before === "+" || rows.find(({ sign }, next) => next > index && sign !== "-")?.sign === "+";
  return isReplaced ? "new" : "old";
}

export function joinNotes(notes: readonly CodeNote[]): CodeNote[] {
  const byRoute = new Map<string, CodeNote>();
  for (const note of notes) {
    const known = byRoute.get(note.route);
    if (known === undefined || (known.text === null && note.text !== null)) byRoute.set(note.route, note);
  }
  return [...byRoute.values()];
}
