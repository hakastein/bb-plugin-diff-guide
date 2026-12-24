import { hasChangedLines, type ChangedFile } from "./diff";
import { isEdited, moveLine } from "./line-edits";
import { formatChangedLine, listChangedLines, parseChangedLine, type ChangedLine, type Piece } from "./piece";
import type { VersionEdits } from "./version-edits";

/** Changed lines of one file; none when the file has no changed lines and is read as a whole. */
export interface FileLines {
  file: ChangedFile;
  lines: ChangedLine[];
}

/** Read lines of one file as they are stored: `version` is the version of the file they were read in. */
export interface FileMarks {
  file: string;
  version: string;
  lines: ChangedLine[];
}

export interface SavedMarks extends FileMarks {
  /** Lines that were edited after the reader had started the file. */
  edited: ChangedLine[];
}

export function selectFileLines(file: ChangedFile, pieces: readonly Piece[]): FileLines {
  return { file, lines: [...new Set(pieces.flatMap((piece) => listChangedLines(file, piece)))] };
}

export function toFileMarks({ file, lines }: FileLines): FileMarks {
  return { file: file.path, version: file.version, lines };
}

/** Moves marks to the files as they are now: an edited line is unread. */
export function moveMarks(
  marks: readonly SavedMarks[],
  files: readonly ChangedFile[],
  edits: VersionEdits,
): SavedMarks[] {
  const byPath = new Map(files.map((file) => [file.path, file]));
  return marks.flatMap((saved): SavedMarks[] => {
    const file = byPath.get(saved.file);
    if (file === undefined) return [];
    if (file.version === saved.version) return [saved];
    const change = edits.find({ from: saved.version, to: file.version });
    if (change === null || !hasChangedLines(file)) return [];
    const move = (line: ChangedLine): ChangedLine[] => {
      const [side, number] = parseChangedLine(line);
      const moved = moveLine(number, change[side]);
      return moved === null ? [] : [formatChangedLine(side, moved)];
    };
    const all = listChangedLines(file, { file: file.path, lines: null });
    const isNew = (line: ChangedLine) => {
      const [side, number] = parseChangedLine(line);
      return isEdited(number, change[side]);
    };
    return [
      {
        file: file.path,
        version: file.version,
        lines: saved.lines.flatMap(move),
        edited: [...new Set([...saved.edited.flatMap(move), ...all.filter(isNew)])],
      },
    ];
  });
}

/** What the reader has read, by file. A line is read once, wherever it appears. */
export class ReadLines {
  private constructor(
    private readonly byFile: ReadonlyMap<string, ReadonlySet<ChangedLine>>,
    private readonly edited: ReadonlyMap<string, ReadonlySet<ChangedLine>>,
  ) {}

  static fromMarks(marks: readonly SavedMarks[]): ReadLines {
    return new ReadLines(
      new Map(marks.map(({ file, lines }) => [file, new Set(lines)])),
      new Map(marks.map(({ file, edited }) => [file, new Set(edited)])),
    );
  }

  hasLine(path: string, line: ChangedLine): boolean {
    return this.byFile.get(path)?.has(line) ?? false;
  }

  hasAll(items: readonly FileLines[]): boolean {
    return items.every(({ file, lines }) =>
      hasChangedLines(file) ? lines.every((line) => this.hasLine(file.path, line)) : this.byFile.has(file.path),
    );
  }

  /** Whether some of the lines were edited after the reader had started their file and are still unread. */
  hasEdited(items: readonly FileLines[]): boolean {
    return items.some(({ file: { path }, lines }) =>
      lines.some((line) => this.edited.get(path)?.has(line) && !this.hasLine(path, line)),
    );
  }

  /** Distinct changed lines and how many of them are read. */
  count(items: readonly FileLines[]): { read: number; total: number } {
    let read = 0;
    let total = 0;
    for (const [path, own] of Map.groupBy(items, ({ file }) => file.path)) {
      const lines = [...new Set(own.flatMap((item) => item.lines))];
      total += lines.length;
      read += lines.filter((line) => this.hasLine(path, line)).length;
    }
    return { read, total };
  }

  add(items: readonly FileLines[]): ReadLines {
    const byFile = new Map(this.byFile);
    for (const { file, lines } of items) {
      byFile.set(file.path, new Set([...(byFile.get(file.path) ?? []), ...lines]));
    }
    return new ReadLines(byFile, this.edited);
  }

  remove(items: readonly FileLines[]): ReadLines {
    const byFile = new Map(this.byFile);
    for (const { file, lines } of items) {
      const rest = (byFile.get(file.path) ?? new Set()).difference(new Set(lines));
      if (rest.size > 0) byFile.set(file.path, rest);
      else byFile.delete(file.path);
    }
    return new ReadLines(byFile, this.edited);
  }
}
