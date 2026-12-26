import { prepareFileTreeInput } from "@pierre/trees/input";
import type { OpenGuide } from "../../application/guide-reader";
import { findUnplaced } from "../../domain/coverage";
import type { ChangedFile } from "../../domain/diff";
import { Guide, type GuideState } from "../../domain/guide";
import type { LineRange } from "../../domain/line-range";
import type { DiagramState } from "../../domain/diagram";
import { findPieceProblem, type Piece, type Side } from "../../domain/piece";
import { selectFileLines, type FileLines } from "../../domain/read-lines";
import type { FileNote } from "../../domain/route";
import type { RouteFile as OwnedFile } from "../../domain/route-files";
import { nameFiles } from "../labels";

export interface KeyCodePiece {
  file: ChangedFile;
  lines: LineRange & { side: Side };
}

/** What a route does to one file. */
export interface RouteFile extends FileLines {
  note: string | null;
  keyCode: KeyCodePiece | null;
}

export interface ReadingRoute {
  /** Empty for the code that no route contains. */
  id: string;
  title: string;
  reason: string | null;
  flow: string | null;
  /** In reading order. */
  files: RouteFile[];
}

export interface ReadingBlock {
  id: string;
  title: string;
  summary: string | null;
  diagram: DiagramState;
  routes: ReadingRoute[];
  files: RouteFile[];
}

export interface PlannedFile extends FileLines {
  parts: OwnedFile[];
}

/** A guide laid over the current diff. */
export interface ReadingPlan {
  guide: GuideState;
  /** Changed files from the top of the folder tree to its bottom. */
  files: PlannedFile[];
  /** Short names of the changed files by path. */
  fileNames: ReadonlyMap<string, string>;
  /** All of them; the code that no route contains is last. */
  routes: ReadingRoute[];
  /** Empty in a flat guide. */
  blocks: ReadingBlock[];
  /** Routes of no block, then the code that no route contains. */
  ungrouped: ReadingRoute[];
}

export function buildReadingPlan({ guide, files }: Pick<OpenGuide, "guide" | "files">): ReadingPlan {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const routes = guide.routes.map(({ id, title, reason, flow, files: notes, steps }): ReadingRoute => {
    const pieces = steps.flatMap((step) => step.pieces);
    return { id, title, reason, flow, files: buildRouteFiles(pieces, notes, byPath) };
  });
  const unplaced: ReadingRoute = {
    id: "",
    title: "Не разложено",
    reason: null,
    flow: null,
    files: buildRouteFiles(findUnplaced(new Guide(guide), { files }).pieces, [], byPath),
  };
  return {
    guide,
    files: prepareFileTreeInput([...byPath.keys()]).paths.flatMap((path) => {
      const file = byPath.get(path);
      return file ? [{ ...selectFileLines(file, [{ file: path, lines: null }]), parts: [] }] : [];
    }),
    fileNames: nameFiles([...byPath.keys()]),
    routes: [...routes, unplaced].filter((route) => route.files.length > 0),
    blocks: [],
    ungrouped: [],
  };
}

/** Files that are no longer in the diff are left out. */
function buildRouteFiles(
  pieces: readonly Piece[],
  notes: readonly FileNote[],
  files: ReadonlyMap<string, ChangedFile>,
): RouteFile[] {
  return [...Map.groupBy(pieces, (piece) => piece.file)].flatMap(([path, own]) => {
    const file = files.get(path);
    if (file === undefined) return [];
    const described = notes.find((note) => note.path === path);
    const lines = described?.keyCode?.lines;
    const isShown = lines && findPieceProblem({ file: path, lines }, file) === null;
    return [
      { ...selectFileLines(file, own), note: described?.note ?? null, keyCode: isShown ? { file, lines } : null },
    ];
  });
}
