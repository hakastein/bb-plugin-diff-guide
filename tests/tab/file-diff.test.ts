import { expect, it } from "vitest";
import { getSide } from "../../src/tab/diff/diff-rows";
import { isUnterminated } from "../../src/tab/diff/file-diff";
import { readFile } from "./read-file";

it("keeps the text of both sides", () => {
  const { text, rows } = readFile([" a", "-b", "+c", "+", " d"]);

  expect(text).toEqual({ old: ["a", "b", "d"], new: ["a", "c", "", "d"] });
  expect(rows.map(({ sign }) => sign).join("")).toBe(" -++ ");
});

it.each([
  ["added", "+", { old: [], new: ["a", "b"] }],
  ["deleted", "-", { old: ["a", "b"], new: [] }],
] as const)("has one side of text in a file that is %s", (kind, sign, text) => {
  expect(readFile([`${sign}a`, `${sign}b`], { kind }).text).toEqual(text);
});

it("knows the sides whose last line has no line break", () => {
  const mark = "\\ No newline at end of file";

  expect(readFile([" a", "-b", mark, "+b"]).unterminated).toEqual(new Set(["old"]));
  expect(readFile([" a", "-b", "+b", mark]).unterminated).toEqual(new Set(["new"]));
  expect(readFile(["-a", "+b", " c", mark]).unterminated).toEqual(new Set(["old", "new"]));
});

const NO_LINE_BREAK = "\\ No newline at end of file";

it.each([
  ["one side", [" a", "-b", NO_LINE_BREAK, "+b", "+c"], [[1, "old"]]],
  [
    "both sides, in a line they share",
    ["-a", "+b", " c", NO_LINE_BREAK],
    [
      [2, "old"],
      [2, "new"],
    ],
  ],
] as const)("marks only the last line of a side without a line break: %s", (_, patch, marked) => {
  const diff = readFile(patch);
  const cells = diff.rows.flatMap((row, index) =>
    (row.sign === " " ? (["old", "new"] as const) : [getSide(row)]).map((side) => ({ row, index, side })),
  );

  expect(cells.filter(({ row, side }) => isUnterminated(diff, row, side)).map((c) => [c.index, c.side])).toEqual(
    marked,
  );
});

it("reads Windows line breaks as line breaks", () => {
  expect(readFile([" a\r", "-b\r", "+c\r"]).text).toEqual({ old: ["a", "b"], new: ["a", "c"] });
});
