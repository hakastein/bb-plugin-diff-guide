import { expect, it } from "vitest";
import { findChanges } from "../../src/tab/state/guide-changes";
import { createGuide, newFile, NOW } from "../builders";

const guide = createGuide();
guide.publish(NOW);
const files = [newFile("a.ts", 1), newFile("b.ts", 1), newFile("c.ts", 1)];
const opened = { guide: guide.toState(), files };
const publishedAt = NOW.toISOString();

it("sees nothing while the guide and the code are the same", () => {
  expect(findChanges(opened, { publishedAt, files: [...files].reverse() })).toBeNull();
});

it("counts edited, added and removed files once", () => {
  const current = [files[0]!, { ...files[1]!, version: "2" }, newFile("d.ts", 1)];
  expect(findChanges(opened, { publishedAt, files: current })).toEqual({ files: 3, isRepublished: false });
});

it("notices a guide published again", () => {
  expect(findChanges(opened, { publishedAt: "later", files })).toEqual({ files: 0, isRepublished: true });
});
