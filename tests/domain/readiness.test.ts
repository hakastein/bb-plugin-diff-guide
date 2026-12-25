import { expect, it } from "vitest";
import { findProblems } from "../../src/domain/readiness";
import { changedFile, createGuide, diffOf, newFile, newLines, wholeFile } from "../builders";

const diff = diffOf(newFile("a.ts", 401), newFile("lock.json", 900));

it("accepts a guide that places everything", () => {
  const guide = createGuide({ overview: "Overview" });
  guide.addRoute({ id: "one", title: "One", reason: "Why", kind: "main" });
  guide.addRoute({ id: "two", title: "Two", reason: "Why", kind: "main" });
  guide.addRoute({ id: "noise", title: "Noise", kind: "mechanical" });
  guide.route("one").addStep({ title: "Step", pieces: [newLines("a.ts", 1, 400)] });
  guide.route("two").addStep({ title: "Step", pieces: [newLines("a.ts", 390, 401)] });
  guide.route("noise").addStep({ title: "Step", pieces: [wholeFile("lock.json")] });
  guide.route("one").describeFile(newLines("a.ts", 1, 12), "Note");
  guide.route("two").describeFile(wholeFile("a.ts"), "Note");

  expect(findProblems(guide, diff)).toEqual([]);
});

it("names everything that is missing at once", () => {
  const guide = createGuide();
  guide.addRoute({ id: "empty", title: "Empty", kind: "main" });
  guide.addRoute({ id: "long", title: "Long", reason: "Why", kind: "main" });
  guide.route("long").addStep({ title: "Removed", pieces: [] });
  guide
    .route("long")
    .addStep({ title: "Step", pieces: [wholeFile("a.ts"), newLines("a.ts", 400, 500), wholeFile("gone.ts")] });

  expect(findProblems(guide, diff)).toEqual([
    "the overview is empty",
    "route empty has no reason",
    "route empty has no steps",
    "step long/1: its code is gone",
    "step long/2: a.ts: 400-500 ends after the last line, 401, of the new side",
    "step long/2: gone.ts is not changed in this diff",
    "route long has 401 changed lines, the limit is 400; split it",
    "route long does not describe a.ts",
    "not placed: lock.json:1-900",
  ]);
});

it("checks what is said about the files of a route", () => {
  const guide = createGuide({ overview: "Overview" });
  const files = diffOf(
    changedFile("a.ts", { added: [{ from: 10, to: 20 }], removed: [{ from: 10, to: 12, after: 9 }] }),
    changedFile("b.ts", { added: [{ from: 1, to: 1 }] }),
  );
  guide.addRoute({ id: "r", title: "Route", reason: "Why", kind: "main" });
  guide.route("r").addStep({ title: "Step", pieces: [wholeFile("a.ts"), wholeFile("b.ts")] });
  guide.route("r").describeFile(newLines("a.ts", 10, 19), "Note");
  guide.route("r").describeFile(newLines("b.ts", 50, 50), "Note");
  guide.route("r").describeFile(wholeFile("gone.ts"), "Note");

  expect(findProblems(guide, files)).toEqual([
    "route r describes gone.ts, which none of its steps shows",
    "route r: the key code b.ts:50 has no changed lines",
    "route r shows 14 lines of key code, the limit is 12",
  ]);
});
