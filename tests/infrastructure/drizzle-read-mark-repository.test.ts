import { beforeEach, expect, it } from "vitest";
import type { ReadMark } from "../../src/domain/read-marks";
import { DrizzleGuideRepository } from "../../src/infrastructure/persistence/drizzle-guide-repository";
import { DrizzleReadMarkRepository } from "../../src/infrastructure/persistence/drizzle-read-mark-repository";
import { createGuide } from "../builders";
import { createDatabase } from "./database";

const mark = (route: string, file: string, changes: Partial<ReadMark> = {}): ReadMark => ({
  route,
  file,
  version: "1",
  lines: ["+1"],
  isEdited: false,
  ...changes,
});

let guides: DrizzleGuideRepository;
let marks: DrizzleReadMarkRepository;

beforeEach(() => {
  const { db } = createDatabase();
  guides = new DrizzleGuideRepository(db);
  marks = new DrizzleReadMarkRepository(db);
  for (const id of ["g1", "g2"]) {
    const guide = createGuide({ id });
    guide.addRoute({ id: "r", title: "Route" });
    guides.save(guide);
  }
});

/** Marks of a guide have no order. */
const expectMarks = (guideId: string, expected: ReadMark[]) => {
  const sort = (list: ReadMark[]) =>
    list.toSorted((a, b) => (`${a.route} ${a.file}` < `${b.route} ${b.file}` ? -1 : 1));
  expect(sort(marks.list(guideId))).toEqual(sort(expected));
};

it("returns the marks of a guide as they were saved", () => {
  const own = [
    mark("r", "a.ts", { lines: ["+2", "+3", "+4", "+10", "-2", "-3"] }),
    mark("", "a.ts", { lines: ["+20"] }),
    mark("", "logo.png", { lines: [] }),
    mark("r", "b.ts", { lines: [], isEdited: true }),
  ];
  marks.save("g1", own);
  marks.save("g2", [mark("r", "a.ts")]);

  expectMarks("g1", own);
  expectMarks("g2", [mark("r", "a.ts")]);
});

it("saves over the same file of the same route and deletes only what is named", () => {
  marks.save("g1", [mark("r", "a.ts", { lines: ["+1", "+2", "-7"] }), mark("s", "a.ts"), mark("r", "b.ts")]);
  const moved = mark("r", "a.ts", { version: "2", lines: ["+3"] });
  marks.save("g1", [moved]);
  marks.delete("g1", [{ route: "s", file: "a.ts" }]);

  expectMarks("g1", [moved, mark("r", "b.ts")]);
});

it("keeps the marks when the author changes the guide and drops them with the guide", () => {
  for (const id of ["g1", "g2"]) marks.save(id, [mark("r", "a.ts")]);
  const guide = guides.find("g1")!;
  guide.updateRoute("r", { title: "Renamed" });
  guides.save(guide);
  guides.delete("g2");

  expectMarks("g1", [mark("r", "a.ts")]);
  expectMarks("g2", []);
});
