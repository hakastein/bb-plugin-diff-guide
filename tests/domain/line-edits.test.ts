import { describe, expect, it } from "vitest";
import { moveLine, moveRange, type LineEdit } from "../../src/domain/line-edits";

const insert = (before: number, newCount: number): LineEdit => ({
  start: before,
  count: 0,
  newStart: before,
  newCount,
});

describe("a line after edits", () => {
  const edits: LineEdit[] = [
    { start: 3, count: 0, newStart: 3, newCount: 2 },
    { start: 5, count: 2, newStart: 7, newCount: 1 },
    { start: 10, count: 1, newStart: 11, newCount: 0 },
  ];

  it.each([
    [2, 2],
    [3, 5],
    [4, 6],
    [5, null],
    [6, null],
    [7, 8],
    [10, null],
    [11, 11],
  ])("%s becomes %s", (line, moved) => {
    expect(moveLine(line, edits)).toBe(moved);
  });
});

describe("lines 10-20 after an edit", () => {
  it.each<[string, LineEdit, { from: number; to: number } | null, boolean]>([
    ["above", insert(1, 3), { from: 13, to: 23 }, false],
    ["right above", insert(10, 3), { from: 13, to: 23 }, false],
    ["inside", insert(11, 3), { from: 10, to: 23 }, true],
    ["right below", insert(21, 3), { from: 10, to: 20 }, false],
    ["of the first line", { start: 9, count: 2, newStart: 9, newCount: 4 }, { from: 9, to: 22 }, true],
    ["of the last line", { start: 20, count: 1, newStart: 20, newCount: 3 }, { from: 10, to: 22 }, true],
    ["that cuts the end", { start: 18, count: 9, newStart: 18, newCount: 0 }, { from: 10, to: 17 }, true],
    ["that cuts the start", { start: 5, count: 8, newStart: 5, newCount: 0 }, { from: 5, to: 12 }, true],
    ["that rewrites all", { start: 1, count: 50, newStart: 1, newCount: 2 }, { from: 1, to: 2 }, true],
    ["that removes all", { start: 10, count: 11, newStart: 10, newCount: 0 }, null, true],
  ])("%s", (_, edit, range, isEdited) => {
    expect(moveRange({ from: 10, to: 20 }, [edit])).toEqual({ range, isEdited });
  });
});
