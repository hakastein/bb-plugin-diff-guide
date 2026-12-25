import { relations } from "drizzle-orm";
import { foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { FileMove } from "../../domain/diff";
import { ROUTE_KINDS } from "../../domain/route";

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
    kind: text({ enum: ROUTE_KINDS }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.guideId, table.id] })],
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

export const nodes = sqliteTable(
  "nodes",
  {
    guideId: text()
      .notNull()
      .references(() => guides.id, { onDelete: "cascade" }),
    id: text().notNull(),
    position: integer().notNull(),
    title: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.guideId, table.id] })],
);

export const edges = sqliteTable(
  "edges",
  {
    guideId: text().notNull(),
    fromId: text().notNull(),
    toId: text().notNull(),
    position: integer().notNull(),
    title: text(),
  },
  (table) => [
    primaryKey({ columns: [table.guideId, table.fromId, table.toId] }),
    foreignKey({ columns: [table.guideId, table.fromId], foreignColumns: [nodes.guideId, nodes.id] }).onDelete(
      "cascade",
    ),
    foreignKey({ columns: [table.guideId, table.toId], foreignColumns: [nodes.guideId, nodes.id] }).onDelete("cascade"),
  ],
);

/** Files with read lines, and read files that have no changed lines. */
export const readFiles = sqliteTable(
  "read_files",
  {
    hostId: text().notNull(),
    worktree: text().notNull(),
    path: text().notNull(),
    version: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.hostId, table.worktree, table.path] })],
);

export const readLines = sqliteTable(
  "read_lines",
  {
    hostId: text().notNull(),
    worktree: text().notNull(),
    path: text().notNull(),
    side: text({ enum: ["new", "old"] }).notNull(),
    line: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.hostId, table.worktree, table.path, table.side, table.line] }),
    foreignKey({
      columns: [table.hostId, table.worktree, table.path],
      foreignColumns: [readFiles.hostId, readFiles.worktree, readFiles.path],
    }).onDelete("cascade"),
  ],
);

/** Lines that were edited after the reader had started the file. */
export const editedLines = sqliteTable(
  "edited_lines",
  {
    hostId: text().notNull(),
    worktree: text().notNull(),
    path: text().notNull(),
    side: text({ enum: ["new", "old"] }).notNull(),
    line: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.hostId, table.worktree, table.path, table.side, table.line] }),
    foreignKey({
      columns: [table.hostId, table.worktree, table.path],
      foreignColumns: [readFiles.hostId, readFiles.worktree, readFiles.path],
    }).onDelete("cascade"),
  ],
);

export const guideRelations = relations(guides, ({ many }) => ({
  routes: many(routes),
  nodes: many(nodes),
  edges: many(edges),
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

export const nodeRelations = relations(nodes, ({ one }) => ({
  guide: one(guides, { fields: [nodes.guideId], references: [guides.id] }),
}));

export const edgeRelations = relations(edges, ({ one }) => ({
  guide: one(guides, { fields: [edges.guideId], references: [guides.id] }),
}));

export const readFileRelations = relations(readFiles, ({ many }) => ({
  lines: many(readLines),
  edited: many(editedLines),
}));

export const readLineRelations = relations(readLines, ({ one }) => ({
  file: one(readFiles, {
    fields: [readLines.hostId, readLines.worktree, readLines.path],
    references: [readFiles.hostId, readFiles.worktree, readFiles.path],
  }),
}));

export const editedLineRelations = relations(editedLines, ({ one }) => ({
  file: one(readFiles, {
    fields: [editedLines.hostId, editedLines.worktree, editedLines.path],
    references: [readFiles.hostId, readFiles.worktree, readFiles.path],
  }),
}));
