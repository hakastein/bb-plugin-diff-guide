import { and, eq, ne, notExists } from "drizzle-orm";
import type { ReadMarkRepository } from "../../application/ports";
import type { WorktreeRef } from "../../domain/guide";
import type { ChangedLine } from "../../domain/piece";
import type { FileMarks } from "../../domain/read-lines";
import type { Database } from "./database";
import { readFiles, readLines } from "./schema";

type LineRow = Pick<typeof readLines.$inferSelect, "side" | "line">;

export class DrizzleReadMarkRepository implements ReadMarkRepository {
  constructor(private readonly db: Database) {}

  list({ hostId, worktree }: WorktreeRef): FileMarks[] {
    const rows = this.db.query.readFiles
      .findMany({
        where: and(eq(readFiles.hostId, hostId), eq(readFiles.worktree, worktree)),
        with: { lines: { orderBy: [readLines.side, readLines.line] } },
      })
      .sync();
    return rows.map(({ path, version, lines }) => ({ file: path, version, lines: lines.map(toChangedLine) }));
  }

  add({ hostId, worktree }: WorktreeRef, marks: readonly FileMarks[]): void {
    this.db.transaction((tx) => {
      for (const { file: path, version, lines } of marks) {
        const file = { hostId, worktree, path };
        tx.delete(readFiles)
          .where(and(isFile(file), ne(readFiles.version, version)))
          .run();
        tx.insert(readFiles)
          .values({ ...file, version })
          .onConflictDoNothing()
          .run();
        for (const line of lines) {
          tx.insert(readLines)
            .values({ ...file, ...toLineRow(line) })
            .onConflictDoNothing()
            .run();
        }
      }
    });
  }

  remove({ hostId, worktree }: WorktreeRef, marks: readonly FileMarks[]): void {
    this.db.transaction((tx) => {
      for (const { file: path, lines } of marks) {
        const file = { hostId, worktree, path };
        for (const { side, line } of lines.map(toLineRow)) {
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

type FileKey = WorktreeRef & { path: string };

function isFile({ hostId, worktree, path }: FileKey) {
  return and(eq(readFiles.hostId, hostId), eq(readFiles.worktree, worktree), eq(readFiles.path, path));
}

function isLineOf({ hostId, worktree, path }: FileKey) {
  return and(eq(readLines.hostId, hostId), eq(readLines.worktree, worktree), eq(readLines.path, path));
}

function toLineRow(line: ChangedLine): LineRow {
  return { side: line.startsWith("+") ? "new" : "old", line: Number(line.slice(1)) };
}

function toChangedLine({ side, line }: LineRow): ChangedLine {
  return `${side === "new" ? "+" : "-"}${line}`;
}
