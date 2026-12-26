import { hasChangedLines } from "./diff";
import { moveLine } from "./line-edits";
import { formatChangedLine, parseChangedLine, type ChangedLine } from "./piece";
import type { RouteFile } from "./route-files";
import type { VersionEdits } from "./version-edits";

export interface ReadMarkKey {
  route: string;
  file: string;
}

/** A file the reader has ticked in a route, with the lines it had there. */
export interface ReadMark extends ReadMarkKey {
  version: string;
  lines: ChangedLine[];
  isEdited: boolean;
}

/** Moves marks to the code as it is now; `items` are all files of the routes. */
export function followMarks(marks: readonly ReadMark[], items: readonly RouteFile[], edits: VersionEdits): ReadMark[] {
  const byKey = new Map(items.map((item) => [keyOf(item.route, item.file.path), item]));
  return marks.flatMap((saved): ReadMark[] => {
    const item = byKey.get(keyOf(saved.route, saved.file));
    if (item === undefined) return [];
    const { version } = item.file;
    if (saved.isEdited) return [{ ...saved, version, lines: [], isEdited: true }];
    if (saved.version === version) {
      const covered = new Set(saved.lines);
      return [
        item.lines.every((line) => covered.has(line))
          ? { ...saved, version, lines: item.lines, isEdited: false }
          : { ...saved, version, lines: [], isEdited: true },
      ];
    }
    const change = edits.find({ from: saved.version, to: version });
    if (change === null || !hasChangedLines(item.file)) {
      return [{ ...saved, version, lines: [], isEdited: true }];
    }
    const moved = new Set<ChangedLine>();
    for (const line of saved.lines) {
      const [side, number] = parseChangedLine(line);
      const next = moveLine(number, change[side]);
      if (next === null) return [{ ...saved, version, lines: [], isEdited: true }];
      moved.add(formatChangedLine(side, next));
    }
    return [
      item.lines.every((line) => moved.has(line))
        ? { ...saved, version, lines: item.lines, isEdited: false }
        : { ...saved, version, lines: [], isEdited: true },
    ];
  });
}

/** What the reader has ticked, by route and file. */
export class ReadMarks {
  private constructor(private readonly byKey: ReadonlyMap<string, ReadMark>) {}

  static from(marks: readonly ReadMark[]): ReadMarks {
    return new ReadMarks(new Map(marks.map((mark) => [keyOf(mark.route, mark.file), mark])));
  }

  isRead(item: RouteFile): boolean {
    const mark = this.byKey.get(keyOf(item.route, item.file.path));
    return mark !== undefined && !mark.isEdited;
  }

  isEdited(item: RouteFile): boolean {
    return this.byKey.get(keyOf(item.route, item.file.path))?.isEdited ?? false;
  }

  count(items: readonly RouteFile[]): { read: number; total: number } {
    return { read: items.filter((item) => this.isRead(item)).length, total: items.length };
  }

  set(items: readonly RouteFile[], isRead: boolean): ReadMarks {
    const next = new Map(this.byKey);
    for (const item of items) {
      const key = keyOf(item.route, item.file.path);
      if (isRead) {
        next.set(key, {
          route: item.route,
          file: item.file.path,
          version: item.file.version,
          lines: item.lines,
          isEdited: false,
        });
      } else {
        next.delete(key);
      }
    }
    return new ReadMarks(next);
  }

  /** Restores only `items` to their entries in `previous`, keeping later changes to other pairs. */
  restore(items: readonly RouteFile[], previous: ReadMarks): ReadMarks {
    const next = new Map(this.byKey);
    for (const item of items) {
      const key = keyOf(item.route, item.file.path);
      const saved = previous.byKey.get(key);
      if (saved === undefined) next.delete(key);
      else next.set(key, saved);
    }
    return new ReadMarks(next);
  }
}

function keyOf(route: string, file: string): string {
  return `${route}\0${file}`;
}
