import type { ChangedLine } from "../../domain/piece";
import { selectFileLines, type RouteFile } from "../../domain/route-files";

/** Lines that stay bright in an open file; null when the route owns every changed line of it. */
export function findFocus(item: RouteFile): ReadonlySet<ChangedLine> | null {
  const all = selectFileLines(item.file, [{ file: item.file.path, lines: null }]).lines;
  if (all.length === 0) return null;
  const own = new Set(item.lines);
  return all.every((line) => own.has(line)) ? null : own;
}
