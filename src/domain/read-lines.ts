import { hasChangedLines, type ChangedFile } from "./diff";
import { listChangedLines, type ChangedLine, type Piece } from "./piece";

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

export function selectFileLines(file: ChangedFile, pieces: readonly Piece[]): FileLines {
  return { file, lines: [...new Set(pieces.flatMap((piece) => listChangedLines(file, piece)))] };
}

export function toFileMarks({ file, lines }: FileLines): FileMarks {
  return { file: file.path, version: file.version, lines };
}

/** Marks that belong to the files as they are now. */
export function selectCurrentMarks(marks: readonly FileMarks[], files: readonly ChangedFile[]): FileMarks[] {
  const versions = new Map(files.map((file) => [file.path, file.version]));
  return marks.filter(({ file, version }) => versions.get(file) === version);
}

/** What the reader has read, by file. A line is read once, wherever it appears. */
export class ReadLines {
  private constructor(private readonly byFile: ReadonlyMap<string, ReadonlySet<ChangedLine>>) {}

  static fromMarks(marks: readonly FileMarks[]): ReadLines {
    return new ReadLines(new Map(marks.map(({ file, lines }) => [file, new Set(lines)])));
  }

  hasLine(path: string, line: ChangedLine): boolean {
    return this.byFile.get(path)?.has(line) ?? false;
  }

  hasAll(items: readonly FileLines[]): boolean {
    return items.every(({ file, lines }) =>
      hasChangedLines(file) ? lines.every((line) => this.hasLine(file.path, line)) : this.byFile.has(file.path),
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
    return new ReadLines(byFile);
  }

  remove(items: readonly FileLines[]): ReadLines {
    const byFile = new Map(this.byFile);
    for (const { file, lines } of items) {
      const rest = (byFile.get(file.path) ?? new Set()).difference(new Set(lines));
      if (rest.size > 0) byFile.set(file.path, rest);
      else byFile.delete(file.path);
    }
    return new ReadLines(byFile);
  }
}
