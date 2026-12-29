import { expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import type { PlacedPiece } from "../../src/domain/piece";
import { listRows } from "../../src/tab/diff/diff-rows";
import { placeNotes } from "../../src/tab/diff/place-notes";
import { buildReadingPlan, type ReadingRoute } from "../../src/tab/state/reading-plan";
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

function readNotes(file: ChangedFile, routes: readonly ReadingRoute[], openRoute?: string) {
  const { placed, unplaced, keyRows } = placeNotes(file, routes, openRoute);
  const names = listRows(file).map(({ sign, old, new: line }) => `${sign}${sign === "-" ? old : line}`);
  return {
    placed: placed.map(({ row, side, notes }) => ({
      above: names[row],
      side,
      notes: notes.map(({ opensWith, ...rest }) =>
        opensWith === undefined ? rest : { ...rest, opensWith: names[opensWith] },
      ),
    })),
    unplaced,
    keyRows: new Set([...keyRows].map((row) => names[row])),
  };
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

  expect(readNotes(file, routes).placed).toEqual([
    { above: "+10", side: "new", notes: [note("a", null)] },
    { above: "+13", side: "new", notes: [note("b")] },
    { above: "+40", side: "new", notes: [note("b", null)] },
    { above: "+60", side: "new", notes: [note("a")] },
  ]);
});

it("puts the note at the key code, inside a longer edit too", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(10, 19)], described: lines(15, 16) },
    b: { pieces: [lines(2, 2), lines(40, 63)], described: lines(2, 2) },
  });

  expect(readNotes(file, routes).placed).toEqual([
    { above: "+2", side: "new", notes: [note("b")] },
    { above: "+15", side: "new", notes: [note("a")] },
    { above: "+40", side: "new", notes: [note("b", null)] },
    { above: "+60", side: "new", notes: [note("b", null)] },
  ]);
});

it("keeps the note at key code that belongs to another route now", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(10, 19)], described: lines(41, 42) },
    b: { pieces: [lines(40, 63)], described: lines(40, 40) },
  });

  expect(readNotes(file, routes).placed).toEqual([
    { above: "+10", side: "new", notes: [note("a", null)] },
    { above: "+40", side: "new", notes: [note("b")] },
    { above: "+41", side: "new", notes: [note("a")] },
    { above: "+60", side: "new", notes: [note("b", null)] },
  ]);
});

it("repeats the title at a separate edit after the note", () => {
  const routes = routesOf(file, { a: { pieces: [lines(10, 44)] }, b: { pieces: [lines(60, 63)] } });

  expect(readNotes(file, routes).placed).toEqual([
    { above: "+10", side: "new", notes: [note("a")] },
    { above: "+40", side: "new", notes: [note("a", null)] },
    { above: "+60", side: "new", notes: [note("b")] },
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

  expect(readNotes(short, routes).placed.map(({ above }) => above)).toEqual(["+40", "+60"]);
});

it("puts routes that share a line in one place", () => {
  const routes = routesOf(file, { a: { pieces: [lines(10, 19)] }, b: { pieces: [lines(10, 12)] } });

  expect(readNotes(file, routes).placed[0]).toEqual({
    above: "+10",
    side: "new",
    notes: [note("a"), note("b")],
  });
});

it("puts the note of the only route at its longest code and leaves the rest without a title", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")] } });

  expect(readNotes(file, routes).placed).toEqual([{ above: "+10", side: "new", notes: [onlyNote] }]);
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

  expect(readNotes(edited, routes).placed).toEqual([
    { above: "-5", side: "new", notes: [note("a")] },
    { above: "-30", side: "old", notes: [note("b")] },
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

  expect(readNotes(edited, routes).placed).toEqual([
    { above: "-100", side: "old", notes: [note("a")] },
    { above: "-119", side: "old", notes: [note("b")] },
  ]);
});

it("stands at the top of a deleted file", () => {
  const deleted = changedFile("a.ts", { kind: "deleted", newLines: 0, removed: [{ from: 1, to: 100, after: 0 }] });

  expect(readNotes(deleted, routesOf(deleted, { a: { pieces: [wholeFile("a.ts")] } })).placed).toEqual([
    { above: "-1", side: "old", notes: [onlyNote] },
  ]);
});

it("follows the whole key code: unchanged lines and lines of other routes too", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(15, 19)], described: lines(9, 16) },
    b: { pieces: [lines(10, 14)], described: lines(12, 12) },
  });
  const { placed, keyRows } = readNotes(file, routes);

  expect(placed.slice(0, 2)).toEqual([
    { above: " 9", side: "new", notes: [note("a")] },
    { above: "+12", side: "new", notes: [note("b")] },
  ]);
  expect(keyRows).toEqual(new Set([" 9", "+10", "+11", "+12", "+13", "+14", "+15", "+16"]));
});

it("skips the folded lines of the key code", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")], described: lines(22, 42) } });

  expect(readNotes(file, routes).placed).toEqual([{ above: " 22", side: "new", notes: [onlyNote] }]);

  const folded = routesOf(file, { a: { pieces: [wholeFile("a.ts")], described: lines(25, 42) } });

  expect(readNotes(file, folded).placed).toEqual([{ above: " 38", side: "new", notes: [onlyNote] }]);
});

it("stays at the longest edit when all of the key code is folded", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")], described: lines(25, 30) } });

  expect(readNotes(file, routes).placed).toEqual([{ above: "+10", side: "new", notes: [onlyNote] }]);
});

it("marks the replaced lines with new key code and stands on the old side of old key code", () => {
  const edited = changedFile("a.ts", {
    added: [{ from: 5, to: 6 }],
    removed: [{ from: 5, to: 6, after: 4 }],
  });
  const place = (described: PlacedPiece) =>
    readNotes(edited, routesOf(edited, { a: { pieces: [wholeFile("a.ts")], described } }));

  expect(place(lines(5, 5))).toMatchObject({
    placed: [{ above: "-5", side: "new" }],
    keyRows: new Set(["-5", "-6", "+5"]),
  });
  expect(place(oldLines("a.ts", 5, 6)).placed).toMatchObject([{ above: "-5", side: "old" }]);
});

it("puts a note once when the code of its route has passed to another one", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(50, 51)], described: lines(41, 42) },
    b: { pieces: [wholeFile("a.ts")] },
  });
  const { placed, unplaced } = readNotes(file, routes);

  expect(placed).toContainEqual({ above: "+41", side: "new", notes: [note("a")] });
  expect(unplaced).toEqual([]);
});

it("leaves the note of a file without changed lines out of the diff", () => {
  const renamed = changedFile("a.ts", { kind: "renamed", oldPath: "b.ts" });

  expect(readNotes(renamed, routesOf(renamed, { a: { pieces: [wholeFile("a.ts")] } }))).toMatchObject({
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

  expect(readNotes(edited, routes).placed).toEqual([
    { above: "-5", side: "new", notes: [note("a"), note("b"), note("c")] },
  ]);
});

const opening = (row: string, route: string, text?: string | null) => ({ ...note(route, text), opensWith: row });
const unplacedTitle = { route: "", title: "Не разложено", text: null };

it("opens the note of another route with its own folded row and keeps the notes of the open route", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(2, 2), lines(10, 12), lines(60, 63)] },
    b: { pieces: [lines(13, 44)] },
  });

  expect(readNotes(file, routes, "a").placed).toEqual([
    { above: "+10", side: "new", notes: [note("a", null)] },
    { above: "+13", side: "new", notes: [opening("+13", "b")] },
    { above: "+40", side: "new", notes: [opening("+40", "b", null)] },
    { above: "+60", side: "new", notes: [note("a")] },
  ]);
});

const around: Record<string, Draft> = {
  a: { pieces: [lines(2, 2), lines(15, 19), lines(60, 63)], described: lines(9, 16) },
  b: { pieces: [lines(10, 13)], described: lines(12, 12) },
  c: { pieces: [lines(14, 14), lines(40, 44)] },
};

it("opens a note that stands at a shown line with the next folded line of its route", () => {
  expect(readNotes(file, routesOf(file, around), "b").placed).toEqual([
    { above: " 9", side: "new", notes: [opening("+15", "a")] },
    { above: "+12", side: "new", notes: [note("b")] },
    { above: "+40", side: "new", notes: [opening("+40", "c")] },
    { above: "+60", side: "new", notes: [opening("+60", "a", null)] },
  ]);
});

it("leaves out the key lines of other routes that are shown from the start", () => {
  expect(readNotes(file, routesOf(file, around), "b").keyRows).toEqual(new Set(["+12", "+14", "+15", "+16"]));
});

it("opens a note with the last folded line of its route when none follows it", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(2, 2), lines(10, 12)], described: lines(41, 42) },
    b: { pieces: [lines(13, 63)] },
  });

  expect(readNotes(file, routes, "b").placed).toContainEqual({
    above: "+41",
    side: "new",
    notes: [opening("+12", "a")],
  });
});

it("opens the note at a line of both routes with the next line of its route alone", () => {
  const routes = routesOf(file, { a: { pieces: [lines(10, 19)] }, b: { pieces: [lines(10, 12)] } });

  expect(readNotes(file, routes, "b").placed[0]).toEqual({
    above: "+10",
    side: "new",
    notes: [opening("+13", "a"), note("b")],
  });
});

it.each([
  ["at its own line", lines(12, 12), "+12", ["+12"]],
  ["above an unchanged line", lines(11, 12), " 11", [" 11", "+12"]],
])(
  "shows the note of another route from the start while no fold hides its key code (%s)",
  (_, described, above, keyRows) => {
    const near = changedFile("a.ts", {
      added: [
        { from: 10, to: 10 },
        { from: 12, to: 12 },
        { from: 40, to: 44 },
      ],
    });
    const routes = routesOf(near, {
      a: { pieces: [lines(10, 10)] },
      b: { pieces: [lines(12, 12), lines(40, 44)], described },
    });
    const notes = readNotes(near, routes, "a");

    expect(notes.placed).toEqual([
      { above: "+10", side: "new", notes: [note("a")] },
      { above, side: "new", notes: [note("b")] },
      { above: "+40", side: "new", notes: [opening("+40", "b", null)] },
    ]);
    expect(notes.keyRows).toEqual(new Set(keyRows));
  },
);

it.each([
  [2, " 5"],
  [3, "+1"],
])(
  "puts the note at key code between two changes only while no fold hides it: %i lines beyond the context",
  (hidden, above) => {
    const apart = changedFile("a.ts", {
      added: [
        { from: 1, to: 1 },
        { from: 8 + hidden, to: 8 + hidden },
      ],
    });
    const routes = routesOf(apart, { a: { pieces: [wholeFile("a.ts")], described: lines(5, 6) } });

    expect(readNotes(apart, routes).placed).toEqual([{ above, side: "new", notes: [onlyNote] }]);
  },
);

it("shows the note and the key lines of a route with nothing folded in the file from the start", () => {
  const routes = routesOf(file, {
    a: { pieces: [wholeFile("a.ts")] },
    b: { pieces: [lines(10, 12)], described: lines(10, 12) },
  });
  const { placed, keyRows } = readNotes(file, routes, "a");

  expect(placed).toEqual([
    { above: "+10", side: "new", notes: [note("a"), note("b")] },
    { above: "+40", side: "new", notes: [note("a", null)] },
    { above: "+60", side: "new", notes: [note("a", null)] },
  ]);
  expect(keyRows).toEqual(new Set(["+10", "+11", "+12"]));
});

it("does not hide the note of a route with nothing folded where the open route folds its row", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(50, 51)], described: lines(41, 42) },
    b: { pieces: [lines(10, 63)] },
    c: { pieces: [lines(2, 2)] },
  });

  expect(readNotes(file, routes, "c").placed).toEqual([
    { above: "+2", side: "new", notes: [note("c")] },
    { above: "+10", side: "new", notes: [opening("+10", "b")] },
    { above: "+40", side: "new", notes: [opening("+40", "b", null)] },
    { above: "+41", side: "new", notes: [note("a")] },
    { above: "+60", side: "new", notes: [opening("+60", "b", null)] },
  ]);
});

it("keeps the note of the open route without a row to open with at key code of another route", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(10, 19)], described: lines(41, 42) },
    b: { pieces: [lines(40, 63)], described: lines(40, 40) },
  });

  expect(readNotes(file, routes, "a").placed).toEqual([
    { above: "+10", side: "new", notes: [note("a", null)] },
    { above: "+40", side: "new", notes: [opening("+40", "b")] },
    { above: "+41", side: "new", notes: [note("a")] },
    { above: "+60", side: "new", notes: [opening("+60", "b", null)] },
  ]);
});

it("treats the code that no route contains as an open route", () => {
  const routes = routesOf(file, { a: { pieces: [lines(10, 19)] } });

  expect(readNotes(file, routes, "").placed).toEqual([
    { above: "+10", side: "new", notes: [opening("+10", "a")] },
    { above: "+40", side: "new", notes: [unplacedTitle] },
    { above: "+60", side: "new", notes: [unplacedTitle] },
  ]);
});

it("keeps the notes of all routes under the header of a file without changed lines", () => {
  const renamed = changedFile("a.ts", { kind: "renamed", oldPath: "b.ts" });
  const routes = routesOf(renamed, { a: { pieces: [wholeFile("a.ts")] }, b: { pieces: [wholeFile("a.ts")] } });

  expect(readNotes(renamed, routes, "b").unplaced).toEqual([note("a"), note("b")]);
});

it("returns empty notes when no route owns the file or its sole route has no note", () => {
  const empty = { placed: [], unplaced: [], keyRows: new Set(), waitingKeyRows: [] };

  expect(placeNotes(file, [])).toEqual(empty);

  const guide = createGuide();
  guide.addRoute({ id: "a", title: "a" });
  guide.route("a").addStep({ title: "Step", pieces: [wholeFile("a.ts")] });
  const { routes } = buildReadingPlan({ guide: guide.toState(), files: [file] });

  expect(placeNotes(file, routes)).toEqual(empty);
});

it("still places route titles when multiple routes share a file without notes", () => {
  const shared = changedFile("a.ts", {
    added: [
      { from: 10, to: 14 },
      { from: 40, to: 44 },
    ],
  });
  const guide = createGuide();
  guide.addRoute({ id: "a", title: "a" });
  guide.route("a").addStep({ title: "Step", pieces: [lines(10, 14)] });
  guide.addRoute({ id: "b", title: "b" });
  guide.route("b").addStep({ title: "Step", pieces: [lines(40, 44)] });
  const { routes } = buildReadingPlan({ guide: guide.toState(), files: [shared] });

  expect(readNotes(shared, routes).placed).toEqual([
    { above: "+10", side: "new", notes: [note("a", null)] },
    { above: "+40", side: "new", notes: [note("b", null)] },
  ]);
});
