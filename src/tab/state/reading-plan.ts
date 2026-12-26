import { prepareFileTreeInput } from "@pierre/trees/input";
import type { OpenGuide } from "../../application/guide-reader";
import type { DiagramState } from "../../domain/diagram";
import type { ChangedFile } from "../../domain/diff";
import { Guide, type GuideState } from "../../domain/guide";
import type { LineRange } from "../../domain/line-range";
import { findPieceProblem, type Side } from "../../domain/piece";
import type { FileNote } from "../../domain/route";
import {
  listRouteFiles,
  selectFileLines,
  UNPLACED,
  type FileLines,
  type RouteFile as OwnedFile,
} from "../../domain/route-files";
import { nameFiles } from "../labels";

export interface KeyCodePiece {
  file: ChangedFile;
  lines: LineRange & { side: Side };
}

/** What a route does to one file. */
export interface RouteFile extends OwnedFile {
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
  const owned = listRouteFiles(new Guide(guide), files);
  const ownedByRoute = Map.groupBy(owned, ({ route }) => route);
  const partsByPath = Map.groupBy(owned, ({ file }) => file.path);

  const placedRoutes = guide.routes
    .map(({ id, title, reason, flow, files: notes }): ReadingRoute => ({
      id,
      title,
      reason,
      flow,
      files: attachNotes(ownedByRoute.get(id) ?? [], notes),
    }))
    .filter((route) => route.files.length > 0);

  const unplacedFiles = attachNotes(ownedByRoute.get(UNPLACED) ?? [], []);
  const unplaced: ReadingRoute[] =
    unplacedFiles.length > 0
      ? [{ id: UNPLACED, title: "Не разложено", reason: null, flow: null, files: unplacedFiles }]
      : [];

  const routes = [...placedRoutes, ...unplaced];
  const blockByRoute = new Map(guide.routes.map(({ id, block }) => [id, block]));
  const blocks = guide.blocks
    .map(({ id, title, summary, nodes, edges }): ReadingBlock => {
      const blockRoutes = placedRoutes.filter((route) => blockByRoute.get(route.id) === id);
      return {
        id,
        title,
        summary,
        diagram: { nodes, edges },
        routes: blockRoutes,
        files: blockRoutes.flatMap((route) => route.files),
      };
    })
    .filter((block) => block.files.length > 0);

  const ungrouped = [...placedRoutes.filter((route) => (blockByRoute.get(route.id) ?? null) === null), ...unplaced];

  return {
    guide,
    files: prepareFileTreeInput([...byPath.keys()]).paths.flatMap((path) => {
      const file = byPath.get(path);
      return file
        ? [{ ...selectFileLines(file, [{ file: path, lines: null }]), parts: partsByPath.get(path) ?? [] }]
        : [];
    }),
    fileNames: nameFiles([...byPath.keys()]),
    routes,
    blocks,
    ungrouped,
  };
}

function attachNotes(items: readonly OwnedFile[], notes: readonly FileNote[]): RouteFile[] {
  return items.map((item) => {
    const described = notes.find((note) => note.path === item.file.path);
    const lines = described?.keyCode?.lines;
    const isShown = lines && findPieceProblem({ file: item.file.path, lines }, item.file) === null;
    return { ...item, note: described?.note ?? null, keyCode: isShown ? { file: item.file, lines } : null };
  });
}
