import type { Database } from "better-sqlite3";
import { beforeEach, expect, it } from "vitest";
import { DrizzleGuideRepository } from "../../src/infrastructure/persistence/drizzle-guide-repository";
import { createGuide, newLines, NOW, oldLines, wholeFile } from "../builders";
import { createDatabase } from "./database";

let connection: Database;
let guides: DrizzleGuideRepository;

beforeEach(() => {
  const created = createDatabase();
  connection = created.connection;
  guides = new DrizzleGuideRepository(created.db);
});

function fullGuide(id = "g1") {
  const guide = createGuide({ id, overview: "Overview" });
  for (const route of ["b", "a"]) guide.addRoute({ id: route, title: route, reason: `Why ${route}`, kind: "main" });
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
  for (const node of ["y", "x"]) guide.diagram.addNode(node, node.toUpperCase());
  guide.diagram.connect("y", "x", "calls");
  guide.diagram.connect("x", "y");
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
  guide.diagram.removeNode("y");
  guide.publish(NOW);
  guides.save(guide);

  expect(guides.find("g1")?.toState()).toEqual(guide.toState());
});

it("deletes a guide with everything in it", () => {
  guides.save(fullGuide());
  guides.save(fullGuide("g2"));
  guides.delete("g1");

  const count = (table: string) => connection.prepare(`SELECT count(*) FROM ${table}`).pluck().get();
  expect(["guides", "routes", "route_files", "steps", "pieces", "nodes", "edges"].map(count)).toEqual([
    1, 2, 2, 2, 4, 2, 2,
  ]);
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
