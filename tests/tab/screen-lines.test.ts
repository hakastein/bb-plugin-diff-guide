import { expect, it } from "vitest";
import { listLines } from "../../src/domain/line-range";
import { layOutLines, type Segment } from "../../src/tab/diff-viewer/screen-lines";
import { readFile } from "./read-file";

const { rows } = readFile([" a", "-b", "-c", "-d", "+e", " f", "+g"]);
const whole = [{ rows: { from: 0, to: 6 } }];
const listCells = (segments: readonly Segment[]) =>
  segments.flatMap((segment) => ("lines" in segment ? segment.lines.map((line) => [line.old, line.new]) : []));

it("puts added lines next to the removed ones in two columns", () => {
  const { segments, partners } = layOutLines(rows, whole, "split");

  expect(listCells(segments)).toEqual([[0, 0], [1, 4], [2, null], [3, null], [5, 5], [null, 6]]); // prettier-ignore
  expect([...partners]).toEqual([[1, 4], [4, 1]]); // prettier-ignore
});

it("keeps the order of the diff in one column", () => {
  const { segments, partners } = layOutLines(rows, whole, "unified");

  expect(listCells(segments).map(([old, added]) => old ?? added)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(partners.get(1)).toBe(4);
});

it("pairs only lines that are shown together", () => {
  const { partners } = layOutLines(rows, [{ rows: { from: 0, to: 1 } }, { rows: { from: 4, to: 6 } }], "split");

  expect(partners.size).toBe(0);
});

it("keeps the parts of a long diff that an opened fold does not touch", () => {
  const long = readFile(listLines({ from: 1, to: 400 }).map((line) => ` ${line}`)).rows;
  const listKeys = (from: number) =>
    layOutLines(long, [{ rows: { from, to: 399 } }], "split").segments.map((s) => s.key);
  const [before, after] = [listKeys(130), listKeys(30)];

  expect(new Set(after).size).toBe(after.length);
  expect(after).toEqual(expect.arrayContaining(before.slice(1)));
});
