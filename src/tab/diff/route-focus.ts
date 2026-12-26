import type { ChangedLine } from "../../domain/piece";
import type { RouteFile } from "../../domain/route-files";

/** Lines that stay bright in an open file; null when the route owns every changed line of it. */
export function findFocus(item: RouteFile): ReadonlySet<ChangedLine> | null {
  return new Set();
}
