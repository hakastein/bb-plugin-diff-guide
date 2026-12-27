import type { Database } from "better-sqlite3";
import { beforeEach, expect, it } from "vitest";
import { DrizzleGuideRepository } from "../../src/infrastructure/persistence/drizzle-guide-repository";
import { createGuide, newLines, NOW, oldLines, wholeFile } from "../builders";
import { createDatabase, createOldDatabase } from "./database";

let connection: Database;
let guides: DrizzleGuideRepository;

beforeEach(() => {
  const created = createDatabase();
  connection = created.connection;
  guides = new DrizzleGuideRepository(created.db);
});

function fullGuide(id = "g1") {
  const guide = createGuide({ id, overview: "Overview" });
  for (const route of ["b", "a"]) guide.addRoute({ id: route, title: route, reason: `Why ${route}` });
  guide.route("b").addStep({
    title: "One",
    note: "Note",
    pieces: [newLines("z.ts", 5, 9), oldLines("a.ts", 1, 2), wholeFile("z.ts")],
  });
  guide.route("b").addStep({ title: "Two", pieces: [wholeFile("a.ts")], before: 1 });
  guide.updateRoute("b", { flow: "flowchart TD\n  a --> b" });
  guide.route("b").describeFile(newLines("z.ts", 5, 6), "With key code");
  guide.route("b").describeFile(wholeFile("a.ts"), "Without");
  guide.addMove({ from: "old.ts", to: "z.ts" });
  return guide;
}

function guideWithBlocks() {
  const guide = createGuide();
  for (const block of ["z", "y"]) guide.addBlock({ id: block, title: block, summary: `About ${block}` });
  for (const [route, block] of Object.entries({ b: "y", a: "y", c: "z" })) {
    guide.addRoute({ id: route, title: route, block });
  }
  guide.addRoute({ id: "loose", title: "loose" });
  return guide;
}

it("returns a guide as it was saved, in the same order", () => {
  const guide = fullGuide();
  guides.save(guide);

  expect(guides.find("g1")?.toState()).toEqual(guide.toState());
  expect(guides.find("other")).toBeNull();
});

it("saves a changed guide over the stored one", () => {
  guides.save(fullGuide());
  const guide = guides.find("g1")!;
  guide.route("b").removeStep(1);
  guide.updateRoute("a", { before: "b" });
  guide.publish(NOW);
  guides.save(guide);

  expect(guides.find("g1")?.toState()).toEqual(guide.toState());
});

it("returns blocks with their routes", () => {
  guides.save(guideWithBlocks());

  expect(guides.find("g1")?.toState()).toMatchObject({
    routes: [
      { id: "b", block: "y" },
      { id: "a", block: "y" },
      { id: "c", block: "z" },
      { id: "loose", block: null },
    ],
    blocks: [
      { id: "z", title: "z", summary: "About z" },
      { id: "y", title: "y", summary: "About y" },
    ],
  });
});

it("saves changed blocks over the stored ones", () => {
  guides.save(guideWithBlocks());
  const guide = guides.find("g1")!;
  guide.updateRoute("a", { block: "z" });
  guide.updateBlock("z", { title: "Renamed", summary: "" });
  guide.removeBlock("y");
  guides.save(guide);

  expect(guides.find("g1")?.toState()).toMatchObject({
    blocks: [{ id: "z", title: "Renamed", summary: null }],
    routes: [{ block: null }, { block: "z" }, { block: "z" }, { block: null }],
  });
});

it("deletes a guide with everything in it", () => {
  const other = fullGuide("g2");
  for (const guide of [fullGuide(), other]) {
    guide.addBlock({ id: "block", title: "Block" });
    guide.updateRoute("a", { block: "block" });
    guides.save(guide);
  }
  guides.delete("g1");

  const tables = connection
    .prepare<[], string>(
      `SELECT tables.name FROM sqlite_master AS tables, pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table' AND columns.name = 'guide_id'`,
    )
    .pluck()
    .all();
  const isLeft = (table: string) => connection.prepare(`SELECT 1 FROM ${table} WHERE guide_id = 'g1'`).get();
  expect(tables).toContain("steps");
  expect(tables.filter(isLeft)).toEqual([]);
  expect(guides.find("g1")).toBeNull();
  expect(guides.find("g2")?.toState()).toEqual(other.toState());
});

it("opens a guide that was stored before there were blocks", () => {
  const old = createOldDatabase("0007_route_kind");
  old.exec(`
    INSERT INTO guides (id, host_id, thread_id, worktree, base, title, overview, created_at, updated_at, published_at, moves)
      VALUES ('g1', 'host', 'thread', '/repo', 'main', 'Guide', 'Overview', '1', '2', '3', '[{"from":"b.ts","to":"a.ts"}]');
    INSERT INTO routes (guide_id, id, position, title, reason, flow)
      VALUES ('g1', 'r', 0, 'Route', 'Why', 'flowchart TD'), ('g1', 's', 1, 'Second', NULL, NULL);
    INSERT INTO route_files (guide_id, route_id, path, position, note, side, from_line, to_line, version)
      VALUES ('g1', 'r', 'a.ts', 0, 'Note', 'new', 1, 2, '1');
    INSERT INTO steps (guide_id, route_id, number, position, title, note) VALUES ('g1', 'r', 1, 0, 'Step', 'About');
    INSERT INTO pieces (guide_id, route_id, step_number, position, file, version, side, from_line, to_line)
      VALUES ('g1', 'r', 1, 0, 'a.ts', '1', 'old', 3, 4), ('g1', 'r', 1, 1, 'b.ts', '1', NULL, NULL, NULL);
    INSERT INTO nodes (guide_id, id, position, title) VALUES ('g1', 'r', 0, 'Route'), ('g1', 'queue', 1, 'Queue');
    INSERT INTO edges (guide_id, from_id, to_id, position, title) VALUES ('g1', 'r', 'queue', 0, 'job');
    INSERT INTO read_files (host_id, worktree, path, version) VALUES ('host', '/repo', 'a.ts', '1');
    INSERT INTO read_lines (host_id, worktree, path, side, line) VALUES ('host', '/repo', 'a.ts', 'new', 1);
  `);

  expect(new DrizzleGuideRepository(createDatabase(old).db).find("g1")?.toState()).toEqual({
    id: "g1",
    hostId: "host",
    threadId: "thread",
    worktree: "/repo",
    base: "main",
    moves: [{ from: "b.ts", to: "a.ts" }],
    title: "Guide",
    overview: "Overview",
    createdAt: "1",
    updatedAt: "2",
    publishedAt: "3",
    blocks: [],
    routes: [
      {
        id: "r",
        block: null,
        title: "Route",
        reason: "Why",
        flow: "flowchart TD",
        files: [{ path: "a.ts", note: "Note", keyCode: newLines("a.ts", 1, 2) }],
        steps: [{ number: 1, title: "Step", note: "About", pieces: [oldLines("a.ts", 3, 4), wholeFile("b.ts")] }],
      },
      { id: "s", block: null, title: "Second", reason: null, flow: null, files: [], steps: [] },
    ],
  });
});

it("drops the diagrams of a guide and keeps its blocks and read marks", () => {
  const old = createOldDatabase("0009_guide_blocks");
  old.exec(`
    INSERT INTO guides (id, host_id, thread_id, worktree, base, title, created_at, updated_at)
      VALUES ('g1', 'host', 'thread', '/repo', 'main', 'Guide', '1', '2');
    INSERT INTO routes (guide_id, id, position, title) VALUES ('g1', 'r', 0, 'Route');
    INSERT INTO blocks (guide_id, id, position, title, summary) VALUES ('g1', 'b', 0, 'Block', 'About');
    INSERT INTO block_routes (guide_id, route_id, block_id) VALUES ('g1', 'r', 'b');
    INSERT INTO nodes (guide_id, id, position, title) VALUES ('g1', 'b', 0, 'Block'), ('g1', 'queue', 1, 'Queue');
    INSERT INTO edges (guide_id, from_id, to_id, position) VALUES ('g1', 'b', 'queue', 0);
    INSERT INTO block_nodes (guide_id, block_id, id, position, title)
      VALUES ('g1', 'b', 'r', 0, 'Route'), ('g1', 'b', 'mail', 1, 'Mail');
    INSERT INTO block_edges (guide_id, block_id, from_id, to_id, position) VALUES ('g1', 'b', 'r', 'mail', 0);
    INSERT INTO read_marks (guide_id, route_id, path, version, is_edited) VALUES ('g1', 'r', 'a.ts', '1', 0);
    INSERT INTO read_mark_ranges (guide_id, route_id, path, side, from_line, to_line)
      VALUES ('g1', 'r', 'a.ts', 'new', 1, 2);
  `);
  const { connection: updated, db } = createDatabase(old);

  expect(new DrizzleGuideRepository(db).find("g1")?.toState()).toMatchObject({
    blocks: [{ id: "b", title: "Block", summary: "About" }],
    routes: [{ id: "r", block: "b" }],
  });
  expect(
    updated.prepare("SELECT path, from_line, to_line FROM read_marks JOIN read_mark_ranges USING (path)").all(),
  ).toEqual([{ path: "a.ts", from_line: 1, to_line: 2 }]);
  expect(
    updated
      .prepare("SELECT name FROM sqlite_schema WHERE name IN ('nodes', 'edges', 'block_nodes', 'block_edges')")
      .all(),
  ).toEqual([]);
});

it("finds guides by thread and lists the latest updated first", () => {
  const at = (minute: number) => new Date(NOW.getTime() + minute * 60_000);
  for (const [minute, id] of ["old", "new", "newest"].entries()) {
    const guide = createGuide({ id, threadId: id === "newest" ? "other" : "thread", now: at(minute) });
    if (id === "old") guide.touch(at(10));
    if (id !== "new") guide.publish(at(20));
    guides.save(guide);
  }

  expect(guides.findLatestInThread("thread")?.id).toBe("new");
  expect(guides.findLatestInThread("nobody")).toBeNull();
  expect(guides.listPublished("thread").map(({ id }) => id)).toEqual(["old"]);
  expect(guides.list(2).map(({ id }) => id)).toEqual(["old", "newest"]);
});

it("opens a database that is already up to date", () => {
  guides.save(fullGuide());
  expect(new DrizzleGuideRepository(createDatabase(connection).db).find("g1")).not.toBeNull();
});
