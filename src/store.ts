import { randomBytes } from "node:crypto";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { Guide, Piece, RouteKind } from "./guide";

const SCHEMA = `
CREATE TABLE guides (
  id TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  thread_id TEXT,
  worktree TEXT NOT NULL,
  base TEXT NOT NULL,
  title TEXT NOT NULL,
  overview TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX guides_by_thread ON guides (thread_id, created_at);
CREATE TABLE routes (
  guide_id TEXT NOT NULL REFERENCES guides ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('main', 'mechanical')),
  position REAL NOT NULL,
  PRIMARY KEY (guide_id, id)
);
CREATE UNIQUE INDEX one_mechanical_route ON routes (guide_id) WHERE kind = 'mechanical';
CREATE TABLE steps (
  guide_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  note TEXT,
  position REAL NOT NULL,
  PRIMARY KEY (guide_id, route_id, number),
  FOREIGN KEY (guide_id, route_id) REFERENCES routes ON DELETE CASCADE
);
CREATE TABLE pieces (
  guide_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  step_number INTEGER NOT NULL,
  position INTEGER NOT NULL,
  file TEXT NOT NULL,
  side TEXT CHECK (side IN ('new', 'old')),
  from_line INTEGER,
  to_line INTEGER,
  PRIMARY KEY (guide_id, route_id, step_number, position),
  FOREIGN KEY (guide_id, route_id, step_number) REFERENCES steps ON DELETE CASCADE,
  CHECK ((side IS NULL) = (from_line IS NULL) AND (side IS NULL) = (to_line IS NULL))
);
CREATE TABLE nodes (
  guide_id TEXT NOT NULL REFERENCES guides ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  PRIMARY KEY (guide_id, id)
);
CREATE TABLE edges (
  guide_id TEXT NOT NULL,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  title TEXT,
  PRIMARY KEY (guide_id, from_id, to_id),
  FOREIGN KEY (guide_id, from_id) REFERENCES nodes ON DELETE CASCADE,
  FOREIGN KEY (guide_id, to_id) REFERENCES nodes ON DELETE CASCADE
);`;

export interface StepRef {
  route: string;
  number: number;
}

type GuideRow = Omit<Guide, "routes" | "nodes" | "edges">;
type Changes<T> = { [K in keyof T]?: T[K] | undefined };

const GUIDE_COLUMNS = `id, host_id AS hostId, thread_id AS threadId, worktree, base, title, overview,
  updated_at AS updatedAt, published_at AS publishedAt`;

export type Store = ReturnType<typeof openStore>;

export function openStore(storage: BbPluginApi["storage"]) {
  const db = storage.database();
  db.pragma("foreign_keys = ON");
  storage.migrate(db, [SCHEMA]);

  const run = (sql: string, ...values: unknown[]) => db.prepare(sql).run(...values);
  const all = <T>(sql: string, ...values: unknown[]) => db.prepare(sql).all(...values) as T[];
  const one = <T>(sql: string, ...values: unknown[]) => db.prepare(sql).get(...values) as T | undefined;

  /** Runs an edit of one guide in a transaction and stamps the guide. */
  function edit<T>(guideId: string, change: () => T): T {
    return db.transaction(() => {
      const result = change();
      run("UPDATE guides SET updated_at = ? WHERE id = ?", new Date().toISOString(), guideId);
      return result;
    })();
  }

  function set(table: string, changes: Record<string, unknown>, where: string, ...key: unknown[]): void {
    const entries = Object.entries(changes).filter(([, value]) => value !== undefined);
    if (entries.length === 0) return;
    const columns = entries.map(([column]) => `${column} = ?`).join(", ");
    run(`UPDATE ${table} SET ${columns} WHERE ${where}`, ...entries.map(([, value]) => value), ...key);
  }

  /** A position right before the row matched by `before`, or after every row. */
  function place(table: "routes" | "steps", scope: string, scopeKey: unknown[], before?: { where: string; key: unknown }): number {
    if (before === undefined) {
      return one<{ at: number }>(`SELECT coalesce(max(position), 0) + 1 AS at FROM ${table} WHERE ${scope}`, ...scopeKey)!.at;
    }
    const next = one<{ position: number }>(
      `SELECT position FROM ${table} WHERE ${scope} AND ${before.where} = ?`,
      ...scopeKey,
      before.key,
    )!.position;
    const previous = one<{ at: number | null }>(
      `SELECT max(position) AS at FROM ${table} WHERE ${scope} AND position < ?`,
      ...scopeKey,
      next,
    )!.at;
    return previous === null ? next - 1 : (previous + next) / 2;
  }

  const placeRoute = (guideId: string, before?: string) =>
    place("routes", "guide_id = ?", [guideId], before === undefined ? undefined : { where: "id", key: before });
  const placeStep = (guideId: string, route: string, before?: number) =>
    place(
      "steps",
      "guide_id = ? AND route_id = ?",
      [guideId, route],
      before === undefined ? undefined : { where: "number", key: before },
    );

  function insertPieces(guideId: string, { route, number }: StepRef, pieces: readonly Piece[]): void {
    pieces.forEach(({ file, lines }, position) =>
      run(
        "INSERT INTO pieces VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ...[guideId, route, number, position, file, lines?.side ?? null, lines?.from ?? null, lines?.to ?? null],
      ),
    );
  }

  return {
    createGuide(guide: Pick<Guide, "hostId" | "threadId" | "worktree" | "base" | "title" | "overview">): string {
      const id = randomBytes(4).toString("hex");
      const now = new Date().toISOString();
      run(
        `INSERT INTO guides (id, host_id, thread_id, worktree, base, title, overview, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...[id, guide.hostId, guide.threadId, guide.worktree, guide.base, guide.title, guide.overview, now, now],
      );
      return id;
    },
    updateGuide: (id: string, changes: Changes<Pick<Guide, "title" | "overview" | "base">>) =>
      edit(id, () => set("guides", { ...changes }, "id = ?", id)),
    publishGuide: (id: string) => run("UPDATE guides SET published_at = ? WHERE id = ?", new Date().toISOString(), id),
    deleteGuide: (id: string) => run("DELETE FROM guides WHERE id = ?", id),
    listGuides: (limit: number) =>
      all<GuideRow>(`SELECT ${GUIDE_COLUMNS} FROM guides ORDER BY updated_at DESC, id LIMIT ?`, limit),
    latestGuideId: (threadId: string) =>
      one<{ id: string }>("SELECT id FROM guides WHERE thread_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1", threadId)
        ?.id ?? null,

    getGuide(id: string): Guide | null {
      const guide = one<GuideRow>(`SELECT ${GUIDE_COLUMNS} FROM guides WHERE id = ?`, id);
      if (guide === undefined) return null;
      const pieces = all<{ route: string; step: number; file: string; side: "new" | "old" | null; from: number; to: number }>(
        `SELECT route_id AS route, step_number AS step, file, side, from_line AS "from", to_line AS "to"
         FROM pieces WHERE guide_id = ? ORDER BY position`,
        id,
      );
      const steps = all<{ route: string; number: number; title: string; note: string | null }>(
        "SELECT route_id AS route, number, title, note FROM steps WHERE guide_id = ? ORDER BY position",
        id,
      );
      const routes = all<{ id: string; title: string; kind: RouteKind }>(
        "SELECT id, title, kind FROM routes WHERE guide_id = ? ORDER BY kind = 'mechanical', position",
        id,
      );
      return {
        ...guide,
        routes: routes.map((route) => ({
          ...route,
          steps: steps
            .filter((step) => step.route === route.id)
            .map(({ number, title, note }) => ({
              number,
              title,
              note,
              pieces: pieces
                .filter((piece) => piece.route === route.id && piece.step === number)
                .map(({ file, side, from, to }) => ({ file, lines: side === null ? null : { side, from, to } })),
            })),
        })),
        nodes: all("SELECT id, title FROM nodes WHERE guide_id = ? ORDER BY rowid", id),
        edges: all(
          `SELECT from_id AS "from", to_id AS "to", title FROM edges WHERE guide_id = ? ORDER BY rowid`,
          id,
        ),
      };
    },

    createRoute: (guideId: string, route: { id: string; title: string; kind: RouteKind; before?: string | undefined }) =>
      edit(guideId, () =>
        run(
          "INSERT INTO routes (guide_id, id, title, kind, position) VALUES (?, ?, ?, ?, ?)",
          ...[guideId, route.id, route.title, route.kind, placeRoute(guideId, route.before)],
        ),
      ),
    updateRoute: (guideId: string, id: string, changes: Changes<{ title: string; kind: RouteKind; before: string }>) =>
      edit(guideId, () => {
        const { before, ...columns } = changes;
        const position = before === undefined ? undefined : placeRoute(guideId, before);
        set("routes", { ...columns, position }, "guide_id = ? AND id = ?", guideId, id);
      }),
    deleteRoute: (guideId: string, id: string) =>
      edit(guideId, () => run("DELETE FROM routes WHERE guide_id = ? AND id = ?", guideId, id)),

    createStep: (
      guideId: string,
      step: { route: string; title: string; note: string | null; before?: number | undefined; pieces: readonly Piece[] },
    ): StepRef =>
      edit(guideId, () => {
        const { number } = one<{ number: number }>(
          "SELECT coalesce(max(number), 0) + 1 AS number FROM steps WHERE guide_id = ? AND route_id = ?",
          guideId,
          step.route,
        )!;
        run(
          "INSERT INTO steps (guide_id, route_id, number, title, note, position) VALUES (?, ?, ?, ?, ?, ?)",
          ...[guideId, step.route, number, step.title, step.note, placeStep(guideId, step.route, step.before)],
        );
        const ref = { route: step.route, number };
        insertPieces(guideId, ref, step.pieces);
        return ref;
      }),
    updateStep: (
      guideId: string,
      ref: StepRef,
      changes: Changes<{ title: string; note: string | null; before: number; pieces: readonly Piece[] }>,
    ) =>
      edit(guideId, () => {
        const { before, pieces, ...columns } = changes;
        const key = [guideId, ref.route, ref.number];
        const position = before === undefined ? undefined : placeStep(guideId, ref.route, before);
        set("steps", { ...columns, position }, "guide_id = ? AND route_id = ? AND number = ?", ...key);
        if (pieces === undefined) return;
        run("DELETE FROM pieces WHERE guide_id = ? AND route_id = ? AND step_number = ?", ...key);
        insertPieces(guideId, ref, pieces);
      }),
    deleteStep: (guideId: string, { route, number }: StepRef) =>
      edit(guideId, () =>
        run("DELETE FROM steps WHERE guide_id = ? AND route_id = ? AND number = ?", guideId, route, number),
      ),

    createNode: (guideId: string, id: string, title: string) =>
      edit(guideId, () => run("INSERT INTO nodes (guide_id, id, title) VALUES (?, ?, ?)", guideId, id, title)),
    updateNode: (guideId: string, id: string, title: string) =>
      edit(guideId, () => run("UPDATE nodes SET title = ? WHERE guide_id = ? AND id = ?", title, guideId, id)),
    deleteNode: (guideId: string, id: string) =>
      edit(guideId, () => run("DELETE FROM nodes WHERE guide_id = ? AND id = ?", guideId, id)),
    createEdge: (guideId: string, from: string, to: string, title: string | null) =>
      edit(guideId, () => run("INSERT INTO edges VALUES (?, ?, ?, ?)", guideId, from, to, title)),
    deleteEdge: (guideId: string, from: string, to: string) =>
      edit(guideId, () => run("DELETE FROM edges WHERE guide_id = ? AND from_id = ? AND to_id = ?", guideId, from, to)),
  };
}
