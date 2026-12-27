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

  expect(placeNotes(file, routes)).toEqual([
    { side: "additions", lineNumber: 9, metadata: [note("a", null)] },
    { side: "additions", lineNumber: 12, metadata: [note("b")] },
    { side: "additions", lineNumber: 59, metadata: [note("a")] },
  ]);
});

it("puts the note at the key code, however short it is", () => {
  const routes = routesOf(file, {
    a: { pieces: [lines(2, 2), lines(10, 19)], described: lines(2, 2) },
    b: { pieces: [lines(40, 63)] },
  });

  expect(placeNotes(file, routes)).toEqual([
    { side: "additions", lineNumber: 1, metadata: [note("a")] },
    { side: "additions", lineNumber: 39, metadata: [note("b")] },
  ]);
});

it("puts routes that share a line in one place", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")] }, b: { pieces: [lines(10, 12)] } });

  expect(placeNotes(file, routes)).toEqual([{ side: "additions", lineNumber: 9, metadata: [note("a"), note("b")] }]);
});

it("puts the note of the only route at its longest code and leaves the rest without a title", () => {
  const routes = routesOf(file, { a: { pieces: [wholeFile("a.ts")] } });

  expect(placeNotes(file, routes)).toEqual([{ side: "additions", lineNumber: 9, metadata: [note("a")] }]);
});

it("names the code of the open route without its text, and not at all in a file of its own", () => {
  const shared = routesOf(file, { a: { pieces: [lines(2, 19)] }, b: { pieces: [lines(40, 63)] } });
  expect(placeNotes(file, shared, shared[0]).map(({ metadata }) => metadata)).toEqual([[note("a", null)], [note("b")]]);

  const [own, ...others] = routesOf(file, { a: { pieces: [wholeFile("a.ts")] } });
  expect(others).toEqual([]);
  expect(placeNotes(file, [own!], own)).toEqual([]);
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

  expect(placeNotes(edited, routes)).toEqual([
    { side: "additions", lineNumber: 4, metadata: [note("a")] },
    { side: "deletions", lineNumber: 29, metadata: [note("b")] },
  ]);
});

it("stands at the top of a deleted file", () => {
  const deleted = changedFile("a.ts", { kind: "deleted", newLines: 0, removed: [{ from: 1, to: 100, after: 0 }] });

  expect(placeNotes(deleted, routesOf(deleted, { a: { pieces: [wholeFile("a.ts")] } }))).toEqual([
    { side: "deletions", lineNumber: 0, metadata: [note("a")] },
  ]);
});
