import { expect, it } from "vitest";
import { findProblems } from "../../src/domain/readiness";
import { createGuide, diffOf, newFile, newLines, wholeFile } from "../builders";

const diff = diffOf(newFile("a.ts", 401), newFile("lock.json", 900));

it("accepts a guide that places everything", () => {
  const guide = createGuide({ overview: "Overview" });
  guide.addRoute({ id: "one", title: "One", reason: "Why", kind: "main" });
  guide.addRoute({ id: "two", title: "Two", reason: "Why", kind: "main" });
  guide.addRoute({ id: "noise", title: "Noise", kind: "mechanical" });
  guide.route("one").addStep({ title: "Step", pieces: [newLines("a.ts", 1, 400)] });
  guide.route("two").addStep({ title: "Step", pieces: [newLines("a.ts", 390, 401)] });
  guide.route("noise").addStep({ title: "Step", pieces: [wholeFile("lock.json")] });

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
    "not placed: lock.json:1-900",
  ]);
});
