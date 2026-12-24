import { beforeEach, expect, it } from "vitest";
import type { ChangedLine } from "../../src/domain/piece";
import { DrizzleReadMarkRepository } from "../../src/infrastructure/persistence/drizzle-read-mark-repository";
import { createDatabase } from "./database";

const here = { hostId: "laptop", worktree: "/repo" };
const mark = (file: string, lines: ChangedLine[], version = "1") => ({ file, version, lines, edited: [] });

let marks: DrizzleReadMarkRepository;

beforeEach(() => {
  marks = new DrizzleReadMarkRepository(createDatabase().db);
});

it("collects marks of one worktree", () => {
  marks.add(here, [mark("a.ts", ["+2", "-2"]), mark("logo.png", [])]);
  marks.add(here, [mark("a.ts", ["+10", "+2"])]);
  marks.add({ ...here, hostId: "desktop" }, [mark("b.ts", ["+1"])]);

  expect(marks.list(here)).toEqual([mark("a.ts", ["+2", "+10", "-2"]), mark("logo.png", [])]);
  expect(marks.list({ ...here, worktree: "/other" })).toEqual([]);
});

it("forgets a file when nothing of it is read any more", () => {
  marks.add(here, [mark("a.ts", ["+1", "+2"]), mark("logo.png", [])]);
  marks.remove(here, [mark("a.ts", ["+1"]), mark("logo.png", [])]);
  expect(marks.list(here)).toEqual([mark("a.ts", ["+2"])]);

  marks.remove(here, [mark("a.ts", ["+2"])]);
  expect(marks.list(here)).toEqual([]);
});

it("replaces the marks of the given files", () => {
  marks.add(here, [mark("a.ts", ["+1", "+2"]), mark("b.ts", ["+1"]), mark("c.ts", ["+1"])]);
  const moved = { ...mark("a.ts", ["+3"], "2"), edited: ["+1" as const, "-7" as const] };
  marks.replace(here, ["a.ts", "b.ts"], [moved]);

  expect(marks.list(here)).toEqual([moved, mark("c.ts", ["+1"])]);
});
