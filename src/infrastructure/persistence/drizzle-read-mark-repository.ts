import { and, eq, notExists } from "drizzle-orm";
import type { ReadMarkRepository } from "../../application/ports";
import type { WorktreeRef } from "../../domain/guide";
import { formatChangedLine, parseChangedLine, type ChangedLine } from "../../domain/piece";
import type { FileMarks, SavedMarks } from "../../domain/read-lines";
import type { Database } from "./database";
import { editedLines, readFiles, readLines } from "./schema";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type FileKey = WorktreeRef & { path: string };
type LineTable = typeof readLines | typeof editedLines;

export class DrizzleReadMarkRepository implements ReadMarkRepository {
  constructor(private readonly db: Database) {}

  list({ hostId, worktree }: WorktreeRef): SavedMarks[] {
    const rows = this.db.query.readFiles
      .findMany({
        where: and(eq(readFiles.hostId, hostId), eq(readFiles.worktree, worktree)),
        with: {
          lines: { orderBy: [readLines.side, readLines.line] },
          edited: { orderBy: [editedLines.side, editedLines.line] },
        },
      })
      .sync();
    return rows.map(({ path, version, lines, edited }) => ({
      file: path,
      version,
      lines: lines.map(({ side, line }) => formatChangedLine(side, line)),
      edited: edited.map(({ side, line }) => formatChangedLine(side, line)),
    }));
  }

  replace({ hostId, worktree }: WorktreeRef, paths: readonly string[], marks: readonly SavedMarks[]): void {
    this.db.transaction((tx) => {
      for (const path of paths) {
        tx.delete(readFiles).where(isFile({ hostId, worktree, path })).run();
      }
      for (const { file: path, version, lines, edited } of marks) {
        const file = { hostId, worktree, path };
        addFile(tx, file, version);
        addLines(tx, readLines, file, lines);
        addLines(tx, editedLines, file, edited);
      }
    });
  }

  add({ hostId, worktree }: WorktreeRef, marks: readonly FileMarks[]): void {
    this.db.transaction((tx) => {
      for (const { file: path, version, lines } of marks) {
        const file = { hostId, worktree, path };
        addFile(tx, file, version);
        addLines(tx, readLines, file, lines);
      }
    });
  }

  remove({ hostId, worktree }: WorktreeRef, marks: readonly FileMarks[]): void {
    this.db.transaction((tx) => {
      for (const { file: path, lines } of marks) {
        const file = { hostId, worktree, path };
        for (const [side, line] of lines.map(parseChangedLine)) {
          tx.delete(readLines)
            .where(and(isLineOf(file), eq(readLines.side, side), eq(readLines.line, line)))
            .run();
        }
        const rest = tx.select().from(readLines).where(isLineOf(file));
        tx.delete(readFiles)
          .where(and(isFile(file), notExists(rest)))
          .run();
      }
    });
  }
}

function addFile(tx: Transaction, file: FileKey, version: string): void {
  tx.insert(readFiles)
    .values({ ...file, version })
    .onConflictDoNothing()
    .run();
}

function addLines(tx: Transaction, table: LineTable, file: FileKey, lines: readonly ChangedLine[]): void {
  for (const [side, line] of lines.map(parseChangedLine)) {
    tx.insert(table)
      .values({ ...file, side, line })
      .onConflictDoNothing()
      .run();
  }
}

function isFile({ hostId, worktree, path }: FileKey) {
  return and(eq(readFiles.hostId, hostId), eq(readFiles.worktree, worktree), eq(readFiles.path, path));
}

function isLineOf({ hostId, worktree, path }: FileKey) {
  return and(eq(readLines.hostId, hostId), eq(readLines.worktree, worktree), eq(readLines.path, path));
}
