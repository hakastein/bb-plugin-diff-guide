import { prepareFileTreeInput } from "@pierre/trees/input";
import type { OpenGuide } from "../../application/guide-reader";
import { findUnplaced } from "../../domain/coverage";
import type { ChangedFile } from "../../domain/diff";
import { Guide, type GuideState } from "../../domain/guide";
import type { LineRange } from "../../domain/line-range";
import { findPieceProblem, type Piece, type Side } from "../../domain/piece";
import { selectFileLines, type FileLines, type ReadLines } from "../../domain/read-lines";
import type { FileNote, RouteKind } from "../../domain/route";
import { getFileName, nameFiles } from "../labels";

/** What the reader sees at once: neighbouring pieces of one step. */
export interface Stop extends FileLines {
  pieces: Piece[];
}

export interface ReadingStep {
  key: string;
  title: string;
  note: string | null;
  stops: Stop[];
}

export interface KeyCodePiece {
  file: ChangedFile;
  lines: LineRange & { side: Side };
}

/** What a route does to one file. */
export interface RouteFile extends FileLines {
  note: string | null;
  keyCode: KeyCodePiece | null;
  firstStop: Stop;
}

export interface ReadingRoute {
  id: string;
  title: string;
  reason: string | null;
  flow: string | null;
  kind: RouteKind | "unplaced";
  /** In reading order. */
  files: RouteFile[];
  steps: ReadingStep[];
}

/** A stop with the step and the route it is in. */
export interface Place {
  route: ReadingRoute;
  step: ReadingStep;
  stop: Stop;
}

/** A guide laid over the current diff. */
export interface ReadingPlan {
  guide: GuideState;
  /** Changed files from the top of the folder tree to its bottom. */
  files: FileLines[];
  /** Short names of the changed files by path. */
  fileNames: ReadonlyMap<string, string>;
  routes: ReadingRoute[];
  /** All stops in reading order. */
  places: Place[];
}

/** Pieces this many lines apart are read as one stop. */
const NEARBY = 8;

export function buildReadingPlan({ guide, files }: Pick<OpenGuide, "guide" | "files">): ReadingPlan {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const routes = [...guide.routes.map((route) => buildRoute(route, byPath)), buildUnplacedRoute(guide, files)].filter(
    (route) => route.steps.length > 0,
  );
  return {
    guide,
    files: prepareFileTreeInput([...byPath.keys()]).paths.flatMap((path) => {
      const file = byPath.get(path);
      return file ? [selectFileLines(file, [{ file: path, lines: null }])] : [];
    }),
    fileNames: nameFiles([...byPath.keys()]),
    routes,
    places: routes.flatMap((route) =>
      route.steps.flatMap((step) => step.stops.map((stop): Place => ({ route, step, stop }))),
    ),
  };
}

/** Where the reader is, in terms that outlive an update of the guide. */
export interface Bookmark {
  step: string;
  /** Index of the stop in its step. */
  stop: number;
  /** Index in `places`. */
  position: number;
}

export function createBookmark(places: readonly Place[], position: number): Bookmark {
  const place = places[position];
  return { step: place?.step.key ?? "", stop: place?.step.stops.indexOf(place.stop) ?? 0, position };
}

/** Index of the bookmarked place; when its step is gone, of the one that took its position. */
export function findPosition(places: readonly Place[], { step, stop, position }: Bookmark): number {
  const first = places.findIndex((place) => place.step.key === step);
  const found = first === -1 ? position : first + Math.min(stop, places[first]!.step.stops.length - 1);
  return Math.max(0, Math.min(found, places.length - 1));
}

/**
 * Index of the place to read after `position`: the next unread one, from the top again after the last.
 * A guide that is read as a whole is read again place by place. Null when nothing is left.
 */
export function findNext(places: readonly Place[], position: number, read: ReadLines): number | null {
  const isRead = ({ stop }: Place) => read.hasAll([stop]);
  if (places.every(isRead)) return position + 1 < places.length ? position + 1 : null;
  const isLeft = (place: Place, index: number) => index !== position && !isRead(place);
  const after = places.findIndex((place, index) => index > position && isLeft(place, index));
  const found = after === -1 ? places.findIndex(isLeft) : after;
  return found === -1 ? null : found;
}

export function listStops(route: ReadingRoute): Stop[] {
  return route.steps.flatMap((step) => step.stops);
}

/** Neighbouring steps in one file; `path` is null for steps that go through several files. */
export interface StepGroup {
  path: string | null;
  steps: ReadingStep[];
}

/** The steps keep their order, so a file the route comes back to starts another group. */
export function groupByFile(steps: readonly ReadingStep[]): StepGroup[] {
  const groups: StepGroup[] = [];
  for (const step of steps) {
    const [path = null, ...others] = listPaths(step);
    const own = others.length === 0 ? path : null;
    const group = groups.at(-1);
    if (group?.path === own) group.steps.push(step);
    else groups.push({ path: own, steps: [step] });
  }
  return groups;
}

/** Files of a step in reading order. */
export function listPaths(step: ReadingStep): string[] {
  return [...new Set(step.stops.map(({ file }) => file.path))];
}

/** Steps whose code is no longer in the diff are left out. */
function buildRoute(route: GuideState["routes"][number], files: ReadonlyMap<string, ChangedFile>): ReadingRoute {
  const steps = route.steps
    .map(({ number, title, note, pieces }): ReadingStep => {
      return { key: `${route.id}/${number}`, title, note, stops: buildStops(pieces, files) };
    })
    .filter((step) => step.stops.length > 0);
  const { id, title, reason, flow, kind } = route;
  return { id, title, reason, flow, kind, files: buildRouteFiles(steps, route.files), steps };
}

function buildUnplacedRoute(guide: GuideState, files: ChangedFile[]): ReadingRoute {
  const { pieces } = findUnplaced(new Guide(guide), { files });
  const byPath = new Map(files.map((file) => [file.path, file]));
  const steps = [...Map.groupBy(pieces, (piece) => piece.file)].map(([path, own]): ReadingStep => {
    return { key: `/${path}`, title: getFileName(path), note: null, stops: buildStops(own, byPath) };
  });
  return {
    id: "",
    title: "Не разложено",
    reason: null,
    flow: null,
    kind: "unplaced",
    files: buildRouteFiles(steps, []),
    steps,
  };
}

function buildRouteFiles(steps: readonly ReadingStep[], notes: readonly FileNote[]): RouteFile[] {
  const stops = Map.groupBy(
    steps.flatMap((step) => step.stops),
    ({ file }) => file,
  );
  return [...stops].map(([file, own]): RouteFile => {
    const described = notes.find(({ path }) => path === file.path);
    const lines = described?.keyCode?.lines;
    const isShown = lines && findPieceProblem({ file: file.path, lines }, file) === null;
    return {
      ...selectFileLines(
        file,
        own.flatMap(({ pieces }) => pieces),
      ),
      note: described?.note ?? null,
      keyCode: isShown ? { file, lines } : null,
      firstStop: own[0]!,
    };
  });
}

function buildStops(pieces: readonly Piece[], files: ReadonlyMap<string, ChangedFile>): Stop[] {
  return groupNearby(pieces).flatMap((group) => {
    const file = files.get(group[0]?.file ?? "");
    return file ? [{ ...selectFileLines(file, group), pieces: group }] : [];
  });
}

function groupNearby(pieces: readonly Piece[]): Piece[][] {
  const groups: Piece[][] = [];
  for (const piece of pieces) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    if (group && previous && isNearby(previous, piece)) group.push(piece);
    else groups.push([piece]);
  }
  return groups;
}

function isNearby(previous: Piece, next: Piece): boolean {
  if (previous.file !== next.file || previous.lines === null || next.lines === null) return false;
  const gap = next.lines.from - previous.lines.to;
  return previous.lines.side === next.lines.side && gap > 0 && gap <= NEARBY;
}
