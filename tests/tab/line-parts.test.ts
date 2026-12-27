import { expect, it } from "vitest";
import { splitLine } from "../../src/tab/diff-viewer/line-parts";
import { markWords } from "../../src/tab/diff-viewer/word-marks";

const listMarked = (text: string, marks: { from: number; to: number }[]) =>
  marks.map(({ from, to }) => text.slice(from, to));

it("marks the changed words of a line", () => {
  const text = { old: "const total = count(items, first);", new: "const total = count(items, second);" };
  const marks = markWords(text);

  expect(listMarked(text.old, marks.old)).toEqual(["first"]);
  expect(listMarked(text.new, marks.new)).toEqual(["second"]);
});

it("marks neighbouring words together", () => {
  const text = { old: "return the value of the first item", new: "return the value of a new item" };

  expect(listMarked(text.new, markWords(text).new)).toEqual(["a new"]);
});

it("marks nothing in a line rewritten as a whole", () => {
  expect(markWords({ old: "const a = 1;", new: "return render(view);" })).toEqual({ old: [], new: [] });
});

it("cuts colored pieces at the edges of a mark and keeps the text", () => {
  const colors = [
    { content: "const ", color: "red", offset: 0 },
    { content: "name", color: "blue", offset: 6 },
  ];

  expect(splitLine("const name", colors, [{ from: 3, to: 8 }])).toMatchObject([
    { text: "con", isMarked: false, color: "red" },
    { text: "st ", isMarked: true, color: "red" },
    { text: "na", isMarked: true, color: "blue" },
    { text: "me", isMarked: false, color: "blue" },
  ]);
  expect(splitLine("", undefined, [])).toEqual([]);
});
