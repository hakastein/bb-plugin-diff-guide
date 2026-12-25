import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { GuideRepository } from "../../application/ports";
import { Guide, type GuideDetails, type GuideState } from "../../domain/guide";
import type { PlacedPiece } from "../../domain/piece";
import type { FileNote } from "../../domain/route";
import type { Database } from "./database";
import { edges, guides, nodes, pieces, routeFiles, routes, steps } from "./schema";

export class DrizzleGuideRepository implements GuideRepository {
  constructor(private readonly db: Database) {}

  find(id: string): Guide | null {
    const row = this.db.query.guides
      .findFirst({
        where: eq(guides.id, id),
        with: {
          routes: {
            orderBy: routes.position,
            with: {
              files: { orderBy: routeFiles.position },
              steps: { orderBy: steps.position, with: { pieces: { orderBy: pieces.position } } },
            },
          },
          nodes: { orderBy: nodes.position },
          edges: { orderBy: edges.position },
        },
      })
      .sync();
    if (row === undefined) return null;
    return new Guide({
      ...row,
      routes: row.routes.map(({ id, title, reason, flow, kind, files, steps }) => ({
        id,
        title,
        reason,
        flow,
        kind,
        files: files.map(toFileNote),
        steps: steps.map(({ number, title, note, pieces }) => ({ number, title, note, pieces: pieces.map(toPiece) })),
      })),
      nodes: row.nodes.map(({ id, title }) => ({ id, title })),
      edges: row.edges.map(({ fromId, toId, title }) => ({ from: fromId, to: toId, title })),
    });
  }

  findLatestInThread(threadId: string): Guide | null {
    const row = this.db
      .select({ id: guides.id })
      .from(guides)
      .where(eq(guides.threadId, threadId))
      .orderBy(desc(guides.createdAt))
      .limit(1)
      .get();
    return row ? this.find(row.id) : null;
  }

  listPublished(threadId: string): GuideDetails[] {
    return this.db
      .select()
      .from(guides)
      .where(and(eq(guides.threadId, threadId), isNotNull(guides.publishedAt)))
      .orderBy(desc(guides.createdAt))
      .all();
  }

  list(limit: number): GuideDetails[] {
    return this.db.select().from(guides).orderBy(desc(guides.updatedAt)).limit(limit).all();
  }

  save(guide: Guide): void {
    const state = guide.toState();
    const row = toGuideRow(state);
    this.db.transaction((tx) => {
      tx.insert(guides).values(row).onConflictDoUpdate({ target: guides.id, set: row }).run();
      tx.delete(routes).where(eq(routes.guideId, guide.id)).run();
      tx.delete(nodes).where(eq(nodes.guideId, guide.id)).run();
      for (const row of toRouteRows(state)) tx.insert(routes).values(row).run();
      for (const row of toFileRows(state)) tx.insert(routeFiles).values(row).run();
      for (const row of toStepRows(state)) tx.insert(steps).values(row).run();
      for (const row of toPieceRows(state)) tx.insert(pieces).values(row).run();
      for (const row of toNodeRows(state)) tx.insert(nodes).values(row).run();
      for (const row of toEdgeRows(state)) tx.insert(edges).values(row).run();
    });
  }

  delete(id: string): void {
    this.db.delete(guides).where(eq(guides.id, id)).run();
  }
}

function toPiece({ file, version, side, fromLine, toLine }: typeof pieces.$inferSelect): PlacedPiece {
  const isWhole = side === null || fromLine === null || toLine === null;
  return { file, version, lines: isWhole ? null : { side, from: fromLine, to: toLine } };
}

function toFileNote({
  path,
  note,
  movedTo,
  version,
  side,
  fromLine,
  toLine,
}: typeof routeFiles.$inferSelect): FileNote {
  const isBare = version === null || side === null || fromLine === null || toLine === null;
  return {
    path,
    note,
    movedTo,
    keyCode: isBare ? null : { file: path, version, lines: { side, from: fromLine, to: toLine } },
  };
}

function toGuideRow({ routes, nodes, edges, ...details }: GuideState): typeof guides.$inferInsert {
  return details;
}

function toRouteRows(guide: GuideState): (typeof routes.$inferInsert)[] {
  return guide.routes.map(({ id, title, reason, flow, kind }, position) => ({
    guideId: guide.id,
    id,
    title,
    reason,
    flow,
    kind,
    position,
  }));
}

function toFileRows(guide: GuideState): (typeof routeFiles.$inferInsert)[] {
  return guide.routes.flatMap((route) =>
    route.files.map(({ path, note, movedTo, keyCode }, position) => ({
      guideId: guide.id,
      routeId: route.id,
      path,
      position,
      note,
      movedTo,
      version: keyCode?.version,
      side: keyCode?.lines?.side,
      fromLine: keyCode?.lines?.from,
      toLine: keyCode?.lines?.to,
    })),
  );
}

function toStepRows(guide: GuideState): (typeof steps.$inferInsert)[] {
  return guide.routes.flatMap((route) =>
    route.steps.map(({ number, title, note }, position) => ({
      guideId: guide.id,
      routeId: route.id,
      number,
      position,
      title,
      note,
    })),
  );
}

function toPieceRows(guide: GuideState): (typeof pieces.$inferInsert)[] {
  return guide.routes.flatMap((route) =>
    route.steps.flatMap((step) =>
      step.pieces.map(({ file, version, lines }, position) => ({
        guideId: guide.id,
        routeId: route.id,
        stepNumber: step.number,
        position,
        file,
        version,
        side: lines?.side,
        fromLine: lines?.from,
        toLine: lines?.to,
      })),
    ),
  );
}

function toNodeRows(guide: GuideState): (typeof nodes.$inferInsert)[] {
  return guide.nodes.map(({ id, title }, position) => ({ guideId: guide.id, id, title, position }));
}

function toEdgeRows(guide: GuideState): (typeof edges.$inferInsert)[] {
  return guide.edges.map(({ from, to, title }, position) => ({
    guideId: guide.id,
    fromId: from,
    toId: to,
    title,
    position,
  }));
}
