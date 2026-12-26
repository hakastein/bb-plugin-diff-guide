import { and, asc, eq } from "drizzle-orm";
import type { ReadMarkRepository } from "../../application/ports";
import { listLines } from "../../domain/line-range";
import { formatChangedLine, parseChangedLine } from "../../domain/piece";
import type { ReadMark, ReadMarkKey } from "../../domain/read-marks";
import type { Database } from "./database";
import { readMarkRanges, readMarks } from "./schema";

export class DrizzleReadMarkRepository implements ReadMarkRepository {
  constructor(private readonly db: Database) {}

  list(guideId: string): ReadMark[] {
    const rows = this.db.query.readMarks
      .findMany({
        where: eq(readMarks.guideId, guideId),
        with: { ranges: { orderBy: [asc(readMarkRanges.side), asc(readMarkRanges.fromLine)] } },
      })
      .sync();
    return rows.map(({ routeId, path, version, isEdited, ranges }) => ({
      route: routeId,
      file: path,
      version,
      isEdited,
      lines: ranges.flatMap(({ side, fromLine, toLine }) =>
        listLines({ from: fromLine, to: toLine }).map((line) => formatChangedLine(side, line)),
      ),
    }));
  }

  save(guideId: string, marks: readonly ReadMark[]): void {
    if (marks.length === 0) return;
    this.db.transaction((tx) => {
      for (const mark of marks) {
        const row = {
          guideId,
          routeId: mark.route,
          path: mark.file,
          version: mark.version,
          isEdited: mark.isEdited,
        };
        tx.insert(readMarks)
          .values(row)
          .onConflictDoUpdate({
            target: [readMarks.guideId, readMarks.routeId, readMarks.path],
            set: { version: row.version, isEdited: row.isEdited },
          })
          .run();
        tx.delete(readMarkRanges)
          .where(
            and(
              eq(readMarkRanges.guideId, guideId),
              eq(readMarkRanges.routeId, mark.route),
              eq(readMarkRanges.path, mark.file),
            ),
          )
          .run();
        for (const range of toRangeRows(guideId, mark)) tx.insert(readMarkRanges).values(range).run();
      }
    });
  }

  delete(guideId: string, keys: readonly ReadMarkKey[]): void {
    if (keys.length === 0) return;
    this.db.transaction((tx) => {
      for (const { route, file } of keys) {
        tx.delete(readMarks)
          .where(and(eq(readMarks.guideId, guideId), eq(readMarks.routeId, route), eq(readMarks.path, file)))
          .run();
      }
    });
  }
}

function toRangeRows(guideId: string, mark: ReadMark): (typeof readMarkRanges.$inferInsert)[] {
  const bySide = { new: new Set<number>(), old: new Set<number>() };
  for (const line of mark.lines) {
    const [side, number] = parseChangedLine(line);
    bySide[side].add(number);
  }
  return (["new", "old"] as const).flatMap((side) => {
    const sorted = [...bySide[side]].sort((a, b) => a - b);
    const ranges: (typeof readMarkRanges.$inferInsert)[] = [];
    for (const line of sorted) {
      const last = ranges.at(-1);
      if (last?.toLine === line - 1) last.toLine = line;
      else ranges.push({ guideId, routeId: mark.route, path: mark.file, side, fromLine: line, toLine: line });
    }
    return ranges;
  });
}
