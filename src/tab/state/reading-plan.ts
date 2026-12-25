import { prepareFileTreeInput } from "@pierre/trees/input";
import type { OpenGuide } from "../../application/guide-reader";
import { findUnplaced } from "../../domain/coverage";
import type { ChangedFile } from "../../domain/diff";
import { Guide, type GuideState } from "../../domain/guide";
import type { LineRange } from "../../domain/line-range";
import { findPieceProblem, type Piece, type Side } from "../../domain/piece";
import { selectFileLines, type FileLines } from "../../domain/read-lines";
import type { FileNote, RouteKind } from "../../domain/route";
import { nameFiles } from "../labels";

export interface KeyCodePiece {
  file: ChangedFile;
  lines: LineRange & { side: Side };
}

/** What a route does to one file. */
export interface RouteFile extends FileLines {
  note: string | null;
  movedTo: string | null;
  movedFrom: string | null;
  keyCode: KeyCodePiece | null;
}

export interface ReadingRoute {
  id: string;
  title: string;
  reason: string | null;
  flow: string | null;
  kind: RouteKind | "unplaced";
  /** In reading order. */
  files: RouteFile[];
}

/** A guide laid over the current diff. */
export interface ReadingPlan {
  guide: GuideState;
  /** Changed files from the top of the folder tree to its bottom. */
  files: FileLines[];
  /** Short names of the changed files by path. */
  fileNames: ReadonlyMap<string, string>;
  routes: ReadingRoute[];
}

export function buildReadingPlan({ guide, files }: Pick<OpenGuide, "guide" | "files">): ReadingPlan {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const fileNames = nameFiles([...byPath.keys()]);
  const moves = guide.routes.flatMap((route) =>
    route.files.flatMap(({ path, movedTo }) => (movedTo === null ? [] : [{ from: path, to: movedTo }])),
  );
  const toRouteFiles = (pieces: readonly Piece[], notes: readonly FileNote[]) =>
    buildRouteFiles(pieces, notes, byPath).map((item) => ({ ...item, ...nameMove(item.file, moves, fileNames) }));
  const routes = guide.routes.map(({ id, title, reason, flow, kind, files: notes, steps }): ReadingRoute => {
    const pieces = steps.flatMap((step) => step.pieces);
    return { id, title, reason, flow, kind, files: toRouteFiles(pieces, notes) };
  });
  const unplaced: ReadingRoute = {
    id: "",
    title: "Не разложено",
    reason: null,
    flow: null,
    kind: "unplaced",
    files: toRouteFiles(findUnplaced(new Guide(guide), { files }).pieces, []),
  };
  return {
    guide,
    files: prepareFileTreeInput([...byPath.keys()]).paths.flatMap((path) => {
      const file = byPath.get(path);
      return file ? [selectFileLines(file, [{ file: path, lines: null }])] : [];
    }),
    fileNames,
    routes: [...routes, unplaced].filter((route) => route.files.length > 0),
  };
}

function nameMove(
  { path, kind }: ChangedFile,
  moves: readonly { from: string; to: string }[],
  names: ReadonlyMap<string, string>,
): Pick<RouteFile, "movedTo" | "movedFrom"> {
  const to = kind === "deleted" ? moves.find(({ from }) => from === path)?.to : undefined;
  const from = kind === "added" ? moves.find((move) => move.to === path)?.from : undefined;
  return { movedTo: names.get(to ?? "") ?? null, movedFrom: names.get(from ?? "") ?? null };
}

/** Files that are no longer in the diff are left out. */
function buildRouteFiles(
  pieces: readonly Piece[],
  notes: readonly FileNote[],
  files: ReadonlyMap<string, ChangedFile>,
): Omit<RouteFile, "movedTo" | "movedFrom">[] {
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
