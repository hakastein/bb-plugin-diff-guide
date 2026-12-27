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
  /** Null for a title alone: the route has no note here, or it stands at other code of the route. */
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
      const { main, others } = splitByNote(file, item, findRuns(rows, item));
      return [
        ...others.map((run) => ({ run, route, text: null })),
        ...(main ? [{ run: main, route, text: item.note }] : []),
      ];
    })
    .sort((a, b) => a.run[0].index - b.run[0].index);

  const placed: PlacedNotes[] = [];
  for (const { run, route, text } of runs) {
    const above = placed.at(-1);
    const isNamedAbove = above?.metadata.some((note) => note.route === route.id) ?? false;
    const needsTitle = owners.length > 1 && run.length >= TITLED_LINES && !isNamedAbove;
    if (text === null && !needsTitle) continue;
    const note = { route: route.id, title: owners.length > 1 ? route.title : null, text };
    const place = findLineAbove(rows, run);
    if (above?.side === place.side && above.lineNumber === place.lineNumber) above.metadata.push(note);
    else placed.push({ ...place, metadata: [note] });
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
    const line = row.sign === "+" ? formatChangedLine("new", row.new) : formatChangedLine("old", row.old);
    if (!own.has(line)) current = null;
    else if (current) current.push({ index, line });
    else runs.push((current = [{ index, line }]));
  }
  return runs;
}

function splitByNote(
  file: ChangedFile,
  { keyCode }: RouteFile,
  runs: Run[],
): { main?: Run | undefined; others: Run[] } {
  const keyLines = new Set(listKeyLines(file, keyCode));
  for (const run of runs) {
    const at = run.findIndex(({ line }) => keyLines.has(line));
    const [key, ...after] = at < 0 ? [] : run.slice(at);
    if (key === undefined) continue;
    return { main: [key, ...after], others: runs.filter((other) => other !== run) };
  }
  const [main, ...others] = runs.toSorted((a, b) => b.length - a.length);
  return { main, others };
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
