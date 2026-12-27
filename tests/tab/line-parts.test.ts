import { describe, expect, it } from "vitest";
import { wrapLine } from "../../src/tab/diff-viewer/line-layout";
import { splitLine, wrapParts } from "../../src/tab/diff-viewer/line-parts";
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

describe("wrapParts", () => {
  const parts = [
    { text: "const ", isMarked: false, color: "red" },
    { text: "name", isMarked: true, color: "blue", fontStyle: 2 },
  ];

  it("keeps the parts of a line that does not go on", () => {
    expect(wrapParts(parts, [])).toEqual([parts]);
  });

  it("cuts a part at a break and keeps how both halves look", () => {
    expect(wrapParts(parts, [3])).toEqual([
      [{ text: "con", isMarked: false, color: "red" }],
      [
        { text: "st ", isMarked: false, color: "red" },
        { text: "name", isMarked: true, color: "blue", fontStyle: 2 },
      ],
    ]);
  });

  it("does not make an empty part at the edge of a part", () => {
    expect(wrapParts(parts, [6])).toEqual([[parts[0]], [parts[1]]]);
  });

  it("cuts at several breaks, also inside one part", () => {
    const lines = wrapParts(parts, [2, 4, 8]);

    expect(lines.map((line) => line.map(({ text }) => text).join("|"))).toEqual(["co", "ns", "t |na", "me"]);
    expect(lines[2]).toEqual([
      { text: "t ", isMarked: false, color: "red" },
      { text: "na", isMarked: true, color: "blue", fontStyle: 2 },
    ]);
  });

  it("keeps every character of a line that wrapLine wrapped", () => {
    for (const text of [
      "const total = count(items, first); // " + "x".repeat(50),
      "日本語\tabc 😀😀😀 def",
      "\t\tindented",
    ]) {
      const lines = wrapParts(
        splitLine(text, undefined, [{ from: 2, to: 9 }]),
        wrapLine(text, 10, () => 1),
      );
      const screenLines = lines.map((line) => line.map(({ text: part }) => part).join(""));

      expect(screenLines.length).toBeGreaterThan(1);
      expect(screenLines.join("")).toBe(text);
      expect(screenLines.every((screenLine) => screenLine !== "")).toBe(true);
    }
  });
});
