import { relations } from "drizzle-orm";
import { foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { FileMove } from "../../domain/diff";

export const guides = sqliteTable(
  "guides",
  {
    id: text().primaryKey(),
    hostId: text().notNull(),
    threadId: text(),
    worktree: text().notNull(),
    base: text().notNull(),
    moves: text({ mode: "json" }).$type<FileMove[]>().notNull().default([]),
    title: text().notNull(),
    overview: text(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
    publishedAt: text(),
  },
  (table) => [
    index("guides_by_thread").on(table.threadId, table.createdAt),
    index("guides_by_update").on(table.updatedAt),
  ],
);

export const blocks = sqliteTable(
  "blocks",
  {
    guideId: text()
      .notNull()
      .references(() => guides.id, { onDelete: "cascade" }),
    id: text().notNull(),
    position: integer().notNull(),
    title: text().notNull(),
    summary: text(),
  },
  (table) => [primaryKey({ columns: [table.guideId, table.id] })],
);

export const routes = sqliteTable(
  "routes",
  {
    guideId: text()
      .notNull()
      .references(() => guides.id, { onDelete: "cascade" }),
    id: text().notNull(),
    position: integer().notNull(),
    title: text().notNull(),
    reason: text(),
    flow: text(),
  },
  (table) => [primaryKey({ columns: [table.guideId, table.id] })],
);

export const blockRoutes = sqliteTable(
  "block_routes",
  {
    guideId: text().notNull(),
    routeId: text().notNull(),
    blockId: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guideId, table.routeId] }),
    foreignKey({ columns: [table.guideId, table.routeId], foreignColumns: [routes.guideId, routes.id] }).onDelete(
      "cascade",
    ),
    foreignKey({ columns: [table.guideId, table.blockId], foreignColumns: [blocks.guideId, blocks.id] }).onDelete(
      "cascade",
    ),
  ],
);

/** Why a route touches a file; `side`, the lines and the version are null when it has no key code. */
export const routeFiles = sqliteTable(
  "route_files",
  {
    guideId: text().notNull(),
    routeId: text().notNull(),
    path: text().notNull(),
    position: integer().notNull(),
    note: text().notNull(),
    side: text({ enum: ["new", "old"] }),
    fromLine: integer(),
    toLine: integer(),
    version: text(),
  },
  (table) => [
    primaryKey({ columns: [table.guideId, table.routeId, table.path] }),
    foreignKey({ columns: [table.guideId, table.routeId], foreignColumns: [routes.guideId, routes.id] }).onDelete(
      "cascade",
    ),
  ],
);

export const steps = sqliteTable(
  "steps",
  {
    guideId: text().notNull(),
    routeId: text().notNull(),
    number: integer().notNull(),
    position: integer().notNull(),
    title: text().notNull(),
    note: text(),
  },
  (table) => [
    primaryKey({ columns: [table.guideId, table.routeId, table.number] }),
    foreignKey({ columns: [table.guideId, table.routeId], foreignColumns: [routes.guideId, routes.id] }).onDelete(
      "cascade",
    ),
  ],
);

/** `side` and the lines are null when the piece is a whole file. */
export const pieces = sqliteTable(
  "pieces",
  {
    guideId: text().notNull(),
    routeId: text().notNull(),
    stepNumber: integer().notNull(),
    position: integer().notNull(),
    file: text().notNull(),
    side: text({ enum: ["new", "old"] }),
    fromLine: integer(),
    toLine: integer(),
    /** Version of the file the lines are numbered in; empty when it is unknown. */
    version: text().notNull().default(""),
  },
  (table) => [
    primaryKey({ columns: [table.guideId, table.routeId, table.stepNumber, table.position] }),
    foreignKey({
      columns: [table.guideId, table.routeId, table.stepNumber],
      foreignColumns: [steps.guideId, steps.routeId, steps.number],
    }).onDelete("cascade"),
  ],
);

/** Files ticked as read in a route; `routeId` is empty for unplaced changes. */
export const readMarks = sqliteTable(
  "read_marks",
  {
    guideId: text()
      .notNull()
      .references(() => guides.id, { onDelete: "cascade" }),
    routeId: text().notNull(),
    path: text().notNull(),
    version: text().notNull(),
    isEdited: integer({ mode: "boolean" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.guideId, table.routeId, table.path] })],
);

export const readMarkRanges = sqliteTable(
  "read_mark_ranges",
  {
    guideId: text().notNull(),
    routeId: text().notNull(),
    path: text().notNull(),
    side: text({ enum: ["new", "old"] }).notNull(),
    fromLine: integer().notNull(),
    toLine: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guideId, table.routeId, table.path, table.side, table.fromLine] }),
    foreignKey({
      columns: [table.guideId, table.routeId, table.path],
      foreignColumns: [readMarks.guideId, readMarks.routeId, readMarks.path],
    }).onDelete("cascade"),
  ],
);

export const guideRelations = relations(guides, ({ many }) => ({
  blocks: many(blocks),
  blockRoutes: many(blockRoutes),
  routes: many(routes),
}));

export const blockRelations = relations(blocks, ({ one }) => ({
  guide: one(guides, { fields: [blocks.guideId], references: [guides.id] }),
}));

export const blockRouteRelations = relations(blockRoutes, ({ one }) => ({
  guide: one(guides, { fields: [blockRoutes.guideId], references: [guides.id] }),
}));

export const routeRelations = relations(routes, ({ one, many }) => ({
  guide: one(guides, { fields: [routes.guideId], references: [guides.id] }),
  files: many(routeFiles),
  steps: many(steps),
}));

export const routeFileRelations = relations(routeFiles, ({ one }) => ({
  route: one(routes, { fields: [routeFiles.guideId, routeFiles.routeId], references: [routes.guideId, routes.id] }),
}));

export const stepRelations = relations(steps, ({ one, many }) => ({
  route: one(routes, { fields: [steps.guideId, steps.routeId], references: [routes.guideId, routes.id] }),
  pieces: many(pieces),
}));

export const pieceRelations = relations(pieces, ({ one }) => ({
  step: one(steps, {
    fields: [pieces.guideId, pieces.routeId, pieces.stepNumber],
    references: [steps.guideId, steps.routeId, steps.number],
  }),
}));

export const readMarkRelations = relations(readMarks, ({ many }) => ({
  ranges: many(readMarkRanges),
}));

export const readMarkRangeRelations = relations(readMarkRanges, ({ one }) => ({
  mark: one(readMarks, {
    fields: [readMarkRanges.guideId, readMarkRanges.routeId, readMarkRanges.path],
    references: [readMarks.guideId, readMarks.routeId, readMarks.path],
  }),
}));
