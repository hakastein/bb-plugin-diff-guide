import { expect, it } from "vitest";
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

it("reads Windows line breaks as line breaks", () => {
  expect(readFile([" a\r", "-b\r", "+c\r"]).text).toEqual({ old: ["a", "b"], new: ["a", "c"] });
});
