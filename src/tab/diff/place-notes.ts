import type { DiffLineAnnotation } from "@pierre/diffs";
import type { ChangedFile } from "../../domain/diff";
import { formatChangedLine, listChangedLines, type ChangedLine } from "../../domain/piece";
import { listOwners, type ReadingRoute, type RouteFile } from "../state/reading-plan";
import { listRows, type Row } from "./diff-rows";
import { SHOWN_CONTEXT } from "./parse-file-patch";

export interface CodeNote {
  route: string;
  /** Null when the whole file belongs to one route. */
  title: string | null;
  /** Null where only the title of the route stands: its note is at other code of the file, or the file has none. */
  text: string | null;
}

export type PlacedNotes = DiffLineAnnotation<CodeNote[]>;

interface ChangedRow {
  index: number;
  line: ChangedLine;
}

type Run = [ChangedRow, ...ChangedRow[]];

const TITLED_LINES = 3;

export function placeNotes(file: ChangedFile, routes: readonly ReadingRoute[]): PlacedNotes[] {
  const rows = listRows(file);
  const owners = listOwners(routes, file.path);
  const runs = owners
    .flatMap(({ route, item }) => {
      const { main, others } = splitByNote(file, rows, item);
      return [
        ...others.map((run) => ({ run, route, text: null })),
        ...(main ? [{ run: main, route, text: item.note }] : []),
      ];
    })
    .sort((a, b) => a.run[0].index - b.run[0].index);

  const placed: PlacedNotes[] = [];
  for (const { run, route, text } of runs) {
    if (text === null && (owners.length === 1 || run.length < TITLED_LINES)) continue;
    const note = { route: route.id, title: owners.length > 1 ? route.title : null, text };
    const place = findLineAbove(rows, run);
    const above = placed.at(-1);
    if (above?.side !== place.side || above.lineNumber !== place.lineNumber) {
      placed.push({ ...place, metadata: [note] });
      continue;
    }
    const sameRoute = above.metadata.find((other) => other.route === route.id);
    if (sameRoute) sameRoute.text ??= text;
    else above.metadata.push(note);
  }
  return placed;
}

export function listNotedLines(file: ChangedFile, routes: readonly ReadingRoute[]): ReadonlySet<ChangedLine> {
  return new Set(
    listOwners(routes, file.path).flatMap(({ item: { note, keyCode } }) =>
      note === null ? [] : listKeyLines(file, keyCode),
    ),
  );
}

function listKeyLines(file: ChangedFile, keyCode: RouteFile["keyCode"]): ChangedLine[] {
  return keyCode ? listChangedLines(file, { file: file.path, lines: keyCode.lines }) : [];
}

function findRuns(rows: readonly Row[], { lines }: RouteFile): Run[] {
  const own = new Set(lines);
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
    const line = formatRow(row);
    if (!own.has(line)) current = null;
    else if (current) current.push({ index, line });
    else runs.push((current = [{ index, line }]));
  }
  return runs;
}

const formatRow = (row: Row) =>
  row.sign === "+" ? formatChangedLine("new", row.new) : formatChangedLine("old", row.old);

/** The note belongs to the key code, whose lines may have passed to another route since the note was written. */
function splitByNote(file: ChangedFile, rows: readonly Row[], item: RouteFile): { main?: Run; others: Run[] } {
  const runs = findRuns(rows, item);
  const keyLines = new Set(listKeyLines(file, item.keyCode));
  for (const run of runs) {
    const at = run.findIndex(({ line }) => keyLines.has(line));
    const [key, ...after] = at < 0 ? [] : run.slice(at);
    if (key === undefined) continue;
    return { main: [key, ...after], others: runs.filter((other) => other !== run) };
  }
  const [key, ...after] = rows.flatMap((row, index) => {
    const line = row.sign === " " ? null : formatRow(row);
    return line !== null && keyLines.has(line) ? [{ index, line }] : [];
  });
  if (key) return { main: [key, ...after], others: runs };
  const [main, ...others] = runs.toSorted((a, b) => b.length - a.length);
  return main ? { main, others } : { others };
}

/** The viewer shows an annotation under a line; line 0 is the top of the file. */
function findLineAbove(rows: readonly Row[], run: Run): Pick<PlacedNotes, "side" | "lineNumber"> {
  const [{ index }] = run;
  const start = rows[index]!;
  const before = rows[index - 1]?.sign;
  if (start.sign === "+") return { side: "additions", lineNumber: start.new - 1 };
  const isRemoval = before !== "+" && run.every(({ line }) => line.startsWith("-"));
  if (before === "-" || isRemoval) return { side: "deletions", lineNumber: start.old - 1 };
  return { side: "additions", lineNumber: start.new };
}
