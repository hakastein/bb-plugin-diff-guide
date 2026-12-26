import type { ChangedLine } from "./piece";
import type { RouteFile } from "./route-files";
import type { VersionEdits } from "./version-edits";

export interface ReadMarkKey {
  route: string;
  file: string;
}

export interface ReadMark extends ReadMarkKey {
  version: string;
  lines: ChangedLine[];
  isEdited: boolean;
}

/** Moves marks to the code as it is now; `items` are all files of the routes. */
export function followMarks(marks: readonly ReadMark[], items: readonly RouteFile[], edits: VersionEdits): ReadMark[] {
  return [];
}

/** What the reader has ticked, by route and file. */
export class ReadMarks {
  static from(marks: readonly ReadMark[]): ReadMarks {
    return new ReadMarks();
  }

  isRead(item: RouteFile): boolean {
    return false;
  }

  isEdited(item: RouteFile): boolean {
    return false;
  }

  count(items: readonly RouteFile[]): { read: number; total: number } {
    return { read: 0, total: 0 };
  }

  set(items: readonly RouteFile[], isRead: boolean): ReadMarks {
    return this;
  }
}
