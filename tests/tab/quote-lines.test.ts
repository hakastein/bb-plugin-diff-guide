import type { SelectedLineRange } from "@pierre/diffs";
import { applyPatch, parsePatch } from "diff";
import { expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import { quoteLines } from "../../src/tab/diff/quote-lines";
import { changedFile } from "../builders";

const number = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}\n`);

/** Old lines 3-4 become new line 3, old line 9 is gone, new lines 40-41 are added. */
const file = changedFile("src/a.ts", {
  oldLines: 60,
  newLines: 60,
  added: [
    { from: 3, to: 3 },
    { from: 40, to: 41 },
  ],
  removed: [
    { from: 3, to: 4, after: 2 },
    { from: 9, to: 9, after: 7 },
  ],
});
const text = { additionLines: number("new", 60), deletionLines: number("old", 60) };

const quote = (range: SelectedLineRange, changes: Partial<ChangedFile> = {}) =>
  quoteLines({ ...file, ...changes }, text, { lines: range })?.split("\n");
const wrap = (...lines: string[]) => ["```diff", "--- a/src/a.ts", "+++ b/src/a.ts", ...lines, "```"];

it("numbers removed lines on the old side", () => {
  expect(quote({ start: 9, end: 9, side: "deletions" })).toEqual(wrap("@@ -9,1 +7,0 @@", "-old 9"));
});

it("numbers added lines on the new side", () => {
  expect(quote({ start: 40, end: 41, side: "additions" })).toEqual(wrap("@@ -41,0 +40,2 @@", "+new 40", "+new 41"));
});

it("numbers unchanged lines on both sides, whichever side they are picked on", () => {
  const lines = wrap("@@ -6,1 +5,1 @@", " new 5");

  expect(quote({ start: 5, end: 5, side: "additions" })).toEqual(lines);
  expect(quote({ start: 6, end: 6, side: "deletions" })).toEqual(lines);
});

it("keeps the order of the diff when lines are selected upwards across sides", () => {
  expect(quote({ start: 4, end: 4, side: "additions", endSide: "deletions" })).toEqual(
    wrap("@@ -4,2 +3,2 @@", "-old 4", "+new 3", " new 4"),
  );
});

it("leaves out the folded lines between two changes", () => {
  const lines = quote({ start: 9, end: 40, side: "deletions", endSide: "additions" });

  expect(lines).toEqual(
    wrap(
      ...["@@ -9,4 +8,3 @@", "-old 9", " new 8", " new 9", " new 10"],
      ...["@@ -39,3 +37,4 @@", " new 37", " new 38", " new 39", "+new 40"],
    ),
  );
});

it("keeps unfolded lines at the end of a selection", () => {
  expect(quote({ start: 20, end: 30, side: "additions" })).toHaveLength(16);
  expect(quote({ start: 20, end: 40, side: "additions" })).toHaveLength(26);
});

it("quotes one column of two", () => {
  const range = { start: 2, end: 9, side: "additions", endSide: "deletions" } as const;
  const quoteColumn = (column: "additions" | "deletions") =>
    quoteLines(file, text, { lines: range, column })?.split("\n");

  expect(quoteColumn("deletions")).toEqual(
    wrap("@@ -2,8 +2,5 @@", " new 2", "-old 3", "-old 4", " new 4", " new 5", " new 6", " new 7", "-old 9"),
  );
  expect(quoteColumn("additions")).toEqual(
    wrap("@@ -2,5 +2,6 @@", " new 2", "+new 3", " new 4", " new 5", " new 6", " new 7"),
  );
});

it("names both paths of a renamed file and none for the missing side", () => {
  const range = { start: 3, end: 3, side: "additions" } as const;

  expect(quote(range, { kind: "renamed", oldPath: "src/old.ts" })?.slice(1, 3)).toEqual([
    "--- a/src/old.ts",
    "+++ b/src/a.ts",
  ]);
  expect(quote(range, { kind: "added" })?.[1]).toBe("--- /dev/null");
  expect(quote(range, { kind: "deleted" })?.[2]).toBe("+++ /dev/null");
});

it("names the selected part of a line", () => {
  const range = { start: 40, end: 40, side: "additions" } as const;
  const name = (fragment: string) => quoteLines(file, text, { lines: range, fragment })?.split("\n").at(-1);

  expect(name("new")).toBe("Выделено: `new`");
  expect(name("`a`")).toBe("Выделено: `` `a` ``");
});

it("writes a fence longer than the ones in the code", () => {
  const code = { ...text, additionLines: ["```ts\n", ...text.additionLines.slice(1)] };
  const lines = quoteLines(file, code, { lines: { start: 1, end: 1, side: "additions" } })?.split("\n");

  expect(lines?.at(0)).toBe("````diff");
  expect(lines?.at(-1)).toBe("````");
});

it("writes a patch that applies to the old side", () => {
  const edited = changedFile("a.ts", { oldLines: 3, newLines: 4, added: [{ from: 2, to: 2 }] });
  const sides = { deletionLines: ["a\n", "\n", "c\n"], additionLines: ["a\n", "b\n", "\n", "c\n"] };
  const block = quoteLines(edited, sides, { lines: { start: 1, end: 4, side: "additions" } }) ?? "";
  const [patch] = parsePatch(block.replaceAll(/^```.*\n?/gm, ""));

  expect(patch && applyPatch(sides.deletionLines.join(""), patch)).toBe(sides.additionLines.join(""));
});

it("has nothing to quote for a line that is not in the file", () => {
  expect(quoteLines(file, text, { lines: { start: 61, end: 61, side: "additions" } })).toBeNull();
});
