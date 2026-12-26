import { describe, expect, it } from "vitest";
import type { FileEdits } from "../../src/domain/line-edits";
import type { ChangedLine } from "../../src/domain/piece";
import { followMarks, ReadMarks, type ReadMark } from "../../src/domain/read-marks";
import type { RouteFile } from "../../src/domain/route-files";
import { VersionEdits } from "../../src/domain/version-edits";
import { changedFile, newFile, newLines, oldLines, routeFile, wholeFile } from "../builders";

const mark = (route: string, file: string, lines: ChangedLine[], changes: Partial<ReadMark> = {}): ReadMark => ({
  route,
  file,
  version: "1",
  lines,
  isEdited: false,
  ...changes,
});

const editsOf = (edits: Partial<FileEdits> | null) =>
  new VersionEdits([[{ from: "1", to: "2" }, edits && { old: [], new: [], ...edits }]]);

describe("a mark after an edit", () => {
  const file = changedFile("a.ts", {
    version: "2",
    added: [{ from: 1, to: 30 }],
    removed: [{ from: 5, to: 6, after: 90 }],
  });
  const logo = changedFile("logo.png", { version: "2", binary: true });

  it("stays in the routes whose lines only moved", () => {
    const edits = editsOf({
      old: [{ start: 1, count: 0, newStart: 1, newCount: 1 }],
      new: [{ start: 3, count: 1, newStart: 3, newCount: 3 }],
    });
    const marks = [mark("one", "a.ts", ["+2", "+3", "+4"]), mark("two", "a.ts", ["+5", "+6", "-4", "-5"])];
    const items = [
      routeFile("one", file, newLines("a.ts", 2, 6)),
      routeFile("two", file, newLines("a.ts", 7, 8), oldLines("a.ts", 5, 6)),
    ];

    expect(followMarks(marks, items, edits)).toEqual([
      mark("one", "a.ts", [], { version: "2", isEdited: true }),
      mark("two", "a.ts", ["+7", "+8", "-5", "-6"], { version: "2" }),
    ]);
  });

  it.each<[string, ReadMark, RouteFile, VersionEdits]>([
    [
      "a line of the route was deleted",
      mark("r", "a.ts", ["+2", "+3", "+4"]),
      routeFile("r", file, newLines("a.ts", 2, 3)),
      editsOf({ new: [{ start: 3, count: 1, newStart: 3, newCount: 0 }] }),
    ],
    [
      "a line was added inside the route",
      mark("r", "a.ts", ["+2", "+3"]),
      routeFile("r", file, newLines("a.ts", 2, 4)),
      editsOf({ new: [{ start: 3, count: 0, newStart: 3, newCount: 1 }] }),
    ],
    [
      "a removed line of the route was edited",
      mark("r", "a.ts", ["-5", "-6"]),
      routeFile("r", file, oldLines("a.ts", 5, 6)),
      editsOf({ old: [{ start: 5, count: 1, newStart: 5, newCount: 1 }] }),
    ],
    [
      "the version it was set in is no longer known",
      mark("r", "a.ts", ["+2"]),
      routeFile("r", file, newLines("a.ts", 2, 2)),
      editsOf(null),
    ],
    [
      "the file has no lines to compare",
      mark("r", "logo.png", []),
      routeFile("r", logo, wholeFile("logo.png")),
      editsOf({}),
    ],
  ])("is reset when %s", (_, saved, item, edits) => {
    expect(followMarks([saved], [item], edits)).toEqual([{ ...saved, version: "2", lines: [], isEdited: true }]);
  });
});

describe("a mark after the author has split the code again", () => {
  const a = newFile("a.ts", 10);
  const unchanged = new VersionEdits([]);

  it("stays while the route owns only the lines the reader saw", () => {
    const smaller = routeFile("r", a, newLines("a.ts", 1, 2));
    const larger = routeFile("r", a, newLines("a.ts", 1, 5));
    const saved = mark("r", "a.ts", ["+1", "+2", "+3", "+4"]);

    expect(followMarks([saved], [smaller], unchanged)).toEqual([mark("r", "a.ts", ["+1", "+2"])]);
    expect(followMarks([saved], [larger], unchanged)).toEqual([mark("r", "a.ts", [], { isEdited: true })]);
  });

  it("is dropped with its route or its file", () => {
    const kept = mark("r", "a.ts", ["+1"]);
    const marks = [mark("gone", "a.ts", ["+1"]), mark("r", "gone.ts", ["+1"]), kept];

    expect(followMarks(marks, [routeFile("r", a, newLines("a.ts", 1, 1))], unchanged)).toEqual([kept]);
  });
});

it("a reset mark waits for the reader through later edits", () => {
  const reset = { lines: [], isEdited: true };
  const marks = [mark("r", "a.ts", [], reset), mark("r", "logo.png", [], reset)];
  const items = [
    routeFile("r", { ...newFile("a.ts", 3), version: "2" }, wholeFile("a.ts")),
    routeFile("r", changedFile("logo.png", { binary: true }), wholeFile("logo.png")),
  ];

  expect(followMarks(marks, items, editsOf({}))).toEqual([
    mark("r", "a.ts", [], { ...reset, version: "2" }),
    mark("r", "logo.png", [], reset),
  ]);
});

describe("what the reader has ticked", () => {
  const one = routeFile("one", newFile("a.ts", 10), newLines("a.ts", 1, 6));
  const two = routeFile("two", newFile("a.ts", 10), newLines("a.ts", 4, 10));

  it("is counted by files of routes", () => {
    const read = ReadMarks.from([]).set([one], true);

    expect([one, two].map((item) => read.isRead(item))).toEqual([true, false]);
    expect(read.count([one, two])).toEqual({ read: 1, total: 2 });
    expect(read.set([one, two], true).count([one, two])).toEqual({ read: 2, total: 2 });
    expect(read.set([one, two], false).count([one, two])).toEqual({ read: 0, total: 2 });
  });

  it("is told to be edited until it is ticked again", () => {
    const read = ReadMarks.from([mark("one", "a.ts", [], { isEdited: true })]);

    expect([read.isRead(one), read.isEdited(one), read.isEdited(two)]).toEqual([false, true, false]);
    const again = read.set([one], true);
    expect([again.isRead(one), again.isEdited(one)]).toEqual([true, false]);
  });
});
