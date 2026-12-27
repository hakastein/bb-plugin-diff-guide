import { expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import type { PlacedPiece } from "../../src/domain/piece";
import { placeNotes } from "../../src/tab/diff/place-notes";
import { buildReadingPlan } from "../../src/tab/state/reading-plan";
import { changedFile, createGuide, newLines, oldLines, wholeFile } from "../builders";

interface Draft {
  pieces: PlacedPiece[];
  described?: PlacedPiece;
}

function routesOf(file: ChangedFile, drafts: Record<string, Draft>) {
  const guide = createGuide();
  for (const [id, { pieces, described = wholeFile(file.path) }] of Object.entries(drafts)) {
    guide.addRoute({ id, title: id });
    guide.route(id).addStep({ title: "Step", pieces });
    guide.route(id).describeFile(described, `About ${id}`);
  }
  return buildReadingPlan({ guide: guide.toState(), files: [file] }).routes;
}

const lines = (from: number, to: number) => newLines("a.ts", from, to);
const note = (route: string, text: string | null = `About ${route}`) => ({ route, title: route, text });
const onlyNote = { route: "a", title: null, text: "About a" };

const file = changedFile("a.ts", {
  added: [
    { from: 2, to: 2 },
    { from: 10, to: 19 },
    { from: 40, to: 44 },
    { from: 60, to: 63 },
  ],
});

it("puts the note of a route above its longest code, its title above the rest and nothing above an import", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(2, 2), lines(10, 12), lines(60, 63)] },
    b: { pieces: [lines(13, 44)] },
  });

  expect(placeNotes(file, routes).placed).toEqual([
    { side: "additions", lineNumber: 9, metadata: [note("a", null)] },
    { side: "additions", lineNumber: 12, metadata: [note("b")] },
    { side: "additions", lineNumber: 39, metadata: [note("b", null)] },
    { side: "additions", lineNumber: 59, metadata: [note("a")] },
  ]);
});

it("puts the note at the key code, inside a longer edit too", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(10, 19)], described: lines(15, 16) },
    b: { pieces: [lines(2, 2), lines(40, 63)], described: lines(2, 2) },
  });

  expect(placeNotes(file, routes).placed).toEqual([
    { side: "additions", lineNumber: 1, metadata: [note("b")] },
    { side: "additions", lineNumber: 14, metadata: [note("a")] },
    { side: "additions", lineNumber: 39, metadata: [note("b", null)] },
    { side: "additions", lineNumber: 59, metadata: [note("b", null)] },
  ]);
});

it("keeps the note at key code that belongs to another route now", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(10, 19)], described: lines(41, 42) },
    b: { pieces: [lines(40, 63)], described: lines(40, 40) },
  });

  expect(placeNotes(file, routes).placed).toEqual([
    { side: "additions", lineNumber: 9, metadata: [note("a", null)] },
    { side: "additions", lineNumber: 39, metadata: [note("b")] },
    { side: "additions", lineNumber: 40, metadata: [note("a")] },
    { side: "additions", lineNumber: 59, metadata: [note("b", null)] },
  ]);
});

it("repeats the title at a separate edit after the note", () => {
  const routes = routesOf(file, { a: { pieces: [lines(10, 44)] }, b: { pieces: [lines(60, 63)] } });

  expect(placeNotes(file, routes).placed).toEqual([
    { side: "additions", lineNumber: 9, metadata: [note("a")] },
    { side: "additions", lineNumber: 39, metadata: [note("a", null)] },
    { side: "additions", lineNumber: 59, metadata: [note("b")] },
  ]);
});

it("leaves an edit of two lines without a title", () => {
  const short = changedFile("a.ts", {
    added: [
      { from: 2, to: 3 },
      { from: 40, to: 44 },
      { from: 60, to: 64 },
    ],
  });
  const routes = routesOf(short, { a: { pieces: [lines(2, 44)] }, b: { pieces: [lines(60, 64)] } });

  expect(placeNotes(short, routes).placed.map(({ lineNumber }) => lineNumber)).toEqual([39, 59]);
});

it("puts routes that share a line in one place", () => {
  const routes = routesOf(file, { a: { pieces: [lines(10, 19)] }, b: { pieces: [lines(10, 12)] } });

  expect(placeNotes(file, routes).placed[0]).toEqual({
    side: "additions",
    lineNumber: 9,
    metadata: [note("a"), note("b")],
  });
});

it("puts the note of the only route at its longest code and leaves the rest without a title", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")] } });

  expect(placeNotes(file, routes).placed).toEqual([{ side: "additions", lineNumber: 9, metadata: [onlyNote] }]);
});

it("stands above removed lines: on the old side when nothing replaces them", () => {
  const edited = changedFile("a.ts", {
    added: [{ from: 5, to: 5 }],
    removed: [
      { from: 5, to: 6, after: 4 },
      { from: 30, to: 31, after: 28 },
    ],
  });
  const routes = routesOf(edited, { a: { pieces: [lines(5, 5)] }, b: { pieces: [oldLines("a.ts", 30, 31)] } });

  expect(placeNotes(edited, routes).placed).toEqual([
    { side: "additions", lineNumber: 4, metadata: [note("a")] },
    { side: "deletions", lineNumber: 29, metadata: [note("b")] },
  ]);
});

it("stands between removed lines of two routes", () => {
  const edited = changedFile("a.ts", {
    oldLines: 128,
    newLines: 110,
    added: [{ from: 102, to: 104 }],
    removed: [{ from: 100, to: 120, after: 99 }],
  });
  const routes = routesOf(edited, {
    a: { pieces: [oldLines("a.ts", 100, 118)] },
    b: { pieces: [oldLines("a.ts", 119, 120), lines(102, 104)] },
  });

  expect(placeNotes(edited, routes).placed).toEqual([
    { side: "deletions", lineNumber: 99, metadata: [note("a")] },
    { side: "deletions", lineNumber: 118, metadata: [note("b")] },
  ]);
});

it("stands at the top of a deleted file", () => {
  const deleted = changedFile("a.ts", { kind: "deleted", newLines: 0, removed: [{ from: 1, to: 100, after: 0 }] });

  expect(placeNotes(deleted, routesOf(deleted, { a: { pieces: [wholeFile("a.ts")] } })).placed).toEqual([
    { side: "deletions", lineNumber: 0, metadata: [onlyNote] },
  ]);
});

it("follows the whole key code: unchanged lines and lines of other routes too", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(15, 19)], described: lines(9, 16) },
    b: { pieces: [lines(10, 14)], described: lines(12, 12) },
  });
  const { placed, keyRows } = placeNotes(file, routes);

  expect(placed.slice(0, 2)).toEqual([
    { side: "additions", lineNumber: 8, metadata: [note("a")] },
    { side: "additions", lineNumber: 11, metadata: [note("b")] },
  ]);
  expect(keyRows).toEqual(new Set([" 9", "+10", "+11", "+12", "+13", "+14", "+15", "+16"]));
});

it("skips the folded lines of the key code", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")], described: lines(22, 42) } });

  expect(placeNotes(file, routes).placed).toEqual([{ side: "additions", lineNumber: 21, metadata: [onlyNote] }]);

  const folded = routesOf(file, { a: { pieces: [wholeFile("a.ts")], described: lines(25, 42) } });

  expect(placeNotes(file, folded).placed).toEqual([{ side: "additions", lineNumber: 37, metadata: [onlyNote] }]);
});

it("stays at the longest edit when all of the key code is folded", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")], described: lines(25, 30) } });

  expect(placeNotes(file, routes).placed).toEqual([{ side: "additions", lineNumber: 9, metadata: [onlyNote] }]);
});

it("marks the replaced lines with new key code and stands on the old side of old key code", () => {
  const edited = changedFile("a.ts", {
    added: [{ from: 5, to: 6 }],
    removed: [{ from: 5, to: 6, after: 4 }],
  });
  const place = (described: PlacedPiece) =>
    placeNotes(edited, routesOf(edited, { a: { pieces: [wholeFile("a.ts")], described } }));

  expect(place(lines(5, 5))).toMatchObject({
    placed: [{ side: "additions", lineNumber: 4 }],
    keyRows: new Set(["-5", "-6", "+5"]),
  });
  expect(place(oldLines("a.ts", 5, 6)).placed).toMatchObject([{ side: "deletions", lineNumber: 4 }]);
});

it("puts a note once when the code of its route has passed to another one", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(50, 51)], described: lines(41, 42) },
    b: { pieces: [wholeFile("a.ts")] },
  });
  const { placed, unplaced } = placeNotes(file, routes);

  expect(placed).toContainEqual({ side: "additions", lineNumber: 40, metadata: [note("a")] });
  expect(unplaced).toEqual([]);
});

it("leaves the note of a file without changed lines out of the diff", () => {
  const renamed = changedFile("a.ts", { kind: "renamed", oldPath: "b.ts" });

  expect(placeNotes(renamed, routesOf(renamed, { a: { pieces: [wholeFile("a.ts")] } }))).toMatchObject({
    placed: [],
    unplaced: [onlyNote],
  });
});

it("joins the notes of routes that start at one replaced line", () => {
  const edited = changedFile("a.ts", {
    added: [{ from: 5, to: 6 }],
    removed: [{ from: 5, to: 6, after: 4 }],
  });
  const routes = routesOf(edited, {
    a: { pieces: [wholeFile("a.ts")] },
    b: { pieces: [oldLines("a.ts", 5, 6)] },
    c: { pieces: [wholeFile("a.ts")] },
  });

  expect(placeNotes(edited, routes).placed).toEqual([
    { side: "additions", lineNumber: 4, metadata: [note("a"), note("b"), note("c")] },
  ]);
});
