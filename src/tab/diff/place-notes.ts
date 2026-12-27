import type { DiffLineAnnotation } from "@pierre/diffs";
import type { ChangedFile } from "../../domain/diff";
import { formatChangedLine, listChangedLines, type ChangedLine } from "../../domain/piece";
import type { ReadingRoute, RouteFile } from "../state/reading-plan";
import { listRows, type Row } from "./diff-rows";
import { SHOWN_CONTEXT } from "./parse-file-patch";

export interface CodeNote {
  route: string;
  title: string;
  /** Null where the text stands at other code of the route or above the file. */
  text: string | null;
}

export type PlacedNotes = DiffLineAnnotation<CodeNote[]>;

interface Run {
  index: number;
  start: Row;
  lines: ChangedLine[];
}

const TITLED_LINES = 3;

export function placeNotes(
  file: ChangedFile,
  routes: readonly ReadingRoute[],
  openRoute: ReadingRoute | null = null,
): PlacedNotes[] {
  const owners = routes.flatMap((route) =>
    route.files.flatMap((item) => (item.file.path === file.path ? [{ route, item }] : [])),
  );
  if (owners.every(({ route }) => route === openRoute)) return [];

  const runs = owners
    .flatMap(({ route, item }) => {
      const own = findRuns(file, item);
      const main = findMainRun(file, item, own);
      return own.map((run) => ({ ...run, route, text: run === main && route !== openRoute ? item.note : null }));
    })
    .sort((a, b) => a.index - b.index);

  const placed: PlacedNotes[] = [];
  for (const { start, lines, route, text } of runs) {
    const above = placed.at(-1);
    const isNamedAbove = above?.metadata.some((note) => note.route === route.id) ?? false;
    const needsTitle = owners.length > 1 && lines.length >= TITLED_LINES && !isNamedAbove;
    if (text === null && !needsTitle) continue;
    const note = { route: route.id, title: route.title, text };
    const place = findLineAbove(start, lines);
    if (above?.side === place.side && above.lineNumber === place.lineNumber) above.metadata.push(note);
    else placed.push({ ...place, metadata: [note] });
  }
  return placed;
}

function findRuns(file: ChangedFile, { lines }: RouteFile): Run[] {
  const own = new Set(lines);
  const runs: Run[] = [];
  let current: Run | null = null;
  let unchanged = 0;
  for (const [index, row] of listRows(file).entries()) {
    if (row.sign === " ") {
      unchanged += 1;
      if (unchanged > 2 * SHOWN_CONTEXT) current = null;
      continue;
    }
    unchanged = 0;
    const line = row.sign === "+" ? formatChangedLine("new", row.new) : formatChangedLine("old", row.old);
    if (!own.has(line)) current = null;
    else if (current) current.lines.push(line);
    else runs.push((current = { index, start: row, lines: [line] }));
  }
  return runs;
}

function findMainRun(file: ChangedFile, { keyCode }: RouteFile, runs: readonly Run[]): Run | undefined {
  const keyLines = new Set(keyCode ? listChangedLines(file, { file: file.path, lines: keyCode.lines }) : []);
  const [longest] = runs.toSorted((a, b) => b.lines.length - a.lines.length);
  return runs.find(({ lines }) => lines.some((line) => keyLines.has(line))) ?? longest;
}

/** The viewer shows an annotation under a line; line 0 is the top of the file. */
function findLineAbove(start: Row, lines: readonly ChangedLine[]): Pick<PlacedNotes, "side" | "lineNumber"> {
  if (start.sign === "+") return { side: "additions", lineNumber: start.new - 1 };
  if (lines.every((line) => line.startsWith("-"))) return { side: "deletions", lineNumber: start.old - 1 };
  return { side: "additions", lineNumber: start.new };
}
